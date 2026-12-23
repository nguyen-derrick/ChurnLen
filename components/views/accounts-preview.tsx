"use client";

import Link from "next/link";
import { useState } from "react";
import { AccountTable, StatusChoice, useAccountRows, type Sort, type StatusFilter } from "@/components/account-table";
import { useLens } from "@/lib/store";

/** The top of the full account list, with a way into the rest. */
export function AccountsPreview() {
  const { scored } = useLens();
  const [status, setStatus] = useState<StatusFilter>("all");
  const [sort, setSort] = useState<Sort>({ key: "mrr", dir: -1 });
  const rows = useAccountRows({ status, sort });

  return (
    <section className="mt-5 overflow-hidden rounded-2xl border border-edge bg-panel" aria-labelledby="accounts-title">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <h2 id="accounts-title" className="s-h2">
          All Accounts
        </h2>
        <StatusChoice value={status} onChange={setStatus} />
      </div>
      <AccountTable rows={rows.slice(0, 5)} sort={sort} onSort={setSort} />
      {rows.length > 5 && (
        <Link
          href={status === "all" ? "/accounts" : `/accounts?bucket=${encodeURIComponent(status)}`}
          className="flex min-h-11 items-center justify-center border-t border-edge font-medium text-brand hover:underline"
        >
          See All {status === "all" ? scored.length : `${rows.length} ${status}`} Accounts
        </Link>
      )}
    </section>
  );
}
