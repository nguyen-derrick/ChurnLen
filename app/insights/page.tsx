import type { Metadata } from "next";
import { InsightsView } from "@/components/views/insights-view";

export const metadata: Metadata = {
  title: "Insights",
  description: "What stands out across all accounts, with the figures behind each point and what to do about it.",
};

export default function InsightsPage() {
  return <InsightsView />;
}
