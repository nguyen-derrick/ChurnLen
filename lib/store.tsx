"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { DEFAULT_SEED, generateBook } from "./generate";
import { scoreBook, summarize, type BookSummary } from "./score";
import { runRules, type Insight } from "./insights/engine";
import { BOOK_RULES } from "./insights/rules";
import {
  DEFAULT_THRESHOLDS,
  DEFAULT_WEIGHTS,
  type Account,
  type ScoredAccount,
  type Thresholds,
  type Weights,
} from "./types";

type Source = { kind: "seed"; seed: number } | { kind: "csv"; label: string };

interface LensState {
  accounts: Account[];
  scored: ScoredAccount[];
  summary: BookSummary;
  /** Rule-engine findings over the current book. Recomputed, never stored. */
  insights: Insight[];
  weights: Weights;
  thresholds: Thresholds;
  source: Source;

  setWeights: (w: Weights) => void;
  setThresholds: (t: Thresholds) => void;
  regenerate: () => void;
  loadCsv: (accounts: Account[], label: string) => void;
  resetDefaults: () => void;
  clearStored: () => void;
}

const Ctx = createContext<LensState | null>(null);

const STORAGE_KEY = "churnlens.v1";

interface Persisted {
  weights: Weights;
  thresholds: Thresholds;
  source: Source;
  csvAccounts?: Account[];
}

export function LensProvider({ children }: { children: ReactNode }) {
  // Deterministic default book: identical on server and client, so the demo
  // renders instantly with data and without hydration mismatch.
  const [accounts, setAccounts] = useState<Account[]>(() => generateBook(DEFAULT_SEED));
  const [weights, setWeightsState] = useState<Weights>(DEFAULT_WEIGHTS);
  const [thresholds, setThresholdsState] = useState<Thresholds>(DEFAULT_THRESHOLDS);
  const [source, setSource] = useState<Source>({ kind: "seed", seed: DEFAULT_SEED });
  const [hydrated, setHydrated] = useState(false);
  /**
   * Whether this session may write to localStorage.
   *
   * It starts false and is turned on by the first deliberate change, which
   * gives two things the previous version did not have:
   *
   *  1. A visitor who only reads the demo leaves nothing behind at all. The
   *     footer says data is stored only in this browser; now there is nothing
   *     stored until they actually change something.
   *  2. "Clear stored data" genuinely clears. It used to remove the key and
   *     then reset four pieces of state, and those resets re-ran the effect
   *     below, which wrote the key straight back in the same tick. The button
   *     looked like it worked and did not.
   */
  const [persist, setPersist] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Persisted;
        // Reading saved state back is not a new change, but a browser that
        // already holds data stays opted in, so later edits are kept.
        setPersist(true);
        if (saved.weights) setWeightsState({ ...DEFAULT_WEIGHTS, ...saved.weights });
        if (saved.thresholds) setThresholdsState({ ...DEFAULT_THRESHOLDS, ...saved.thresholds });
        if (saved.source?.kind === "csv" && saved.csvAccounts?.length) {
          setAccounts(saved.csvAccounts);
          setSource(saved.source);
        } else if (saved.source?.kind === "seed") {
          setAccounts(generateBook(saved.source.seed));
          setSource(saved.source);
        }
      }
    } catch {
      // corrupt storage: fall through to defaults
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated || !persist) return;
    try {
      const persisted: Persisted = {
        weights,
        thresholds,
        source,
        csvAccounts: source.kind === "csv" ? accounts : undefined,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
    } catch {
      // storage unavailable or full: everything still works in-memory
    }
  }, [hydrated, persist, weights, thresholds, source, accounts]);

  const scored = useMemo(
    () => scoreBook(accounts, weights, thresholds),
    [accounts, weights, thresholds]
  );
  const summary = useMemo(() => summarize(scored, thresholds), [scored, thresholds]);

  const insights = useMemo(
    () => runRules(BOOK_RULES, { scored, summary, weights, thresholds }),
    [scored, summary, weights, thresholds],
  );

  // Each of these is a deliberate user change, so each one opts this browser
  // into storing the result.
  const setWeights = useCallback((w: Weights) => {
    setPersist(true);
    setWeightsState(w);
  }, []);

  const setThresholds = useCallback((t: Thresholds) => {
    setPersist(true);
    setThresholdsState(t);
  }, []);

  const regenerate = useCallback(() => {
    setPersist(true);
    const seed = Math.floor(Math.random() * 2 ** 31);
    setAccounts(generateBook(seed));
    setSource({ kind: "seed", seed });
  }, []);

  const loadCsv = useCallback((incoming: Account[], label: string) => {
    setPersist(true);
    setAccounts(incoming);
    setSource({ kind: "csv", label });
  }, []);

  const resetDefaults = useCallback(() => {
    setPersist(true);
    setWeightsState(DEFAULT_WEIGHTS);
    setThresholdsState(DEFAULT_THRESHOLDS);
  }, []);

  const clearStored = useCallback(() => {
    // Stop writing BEFORE resetting the state below, or the effect above
    // persists the reset and the key comes straight back.
    setPersist(false);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // nothing to clear
    }
    setAccounts(generateBook(DEFAULT_SEED));
    setSource({ kind: "seed", seed: DEFAULT_SEED });
    setWeightsState(DEFAULT_WEIGHTS);
    setThresholdsState(DEFAULT_THRESHOLDS);
  }, []);

  return (
    <Ctx.Provider
      value={{
        accounts,
        scored,
        summary,
        insights,
        weights,
        thresholds,
        source,
        setWeights,
        setThresholds,
        regenerate,
        loadCsv,
        resetDefaults,
        clearStored,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useLens(): LensState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useLens must be used inside LensProvider");
  return ctx;
}
