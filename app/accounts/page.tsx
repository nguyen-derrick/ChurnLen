import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountsView } from "@/components/views/accounts-view";

export const metadata: Metadata = {
  title: "All Accounts",
  description: "Every account with its monthly revenue, health score, 12-week change and main reason.",
};

export default function AccountsPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <AccountsView />
    </Suspense>
  );
}
