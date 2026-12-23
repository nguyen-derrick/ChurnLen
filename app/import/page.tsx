import type { Metadata } from "next";
import { ImportView } from "@/components/views/import-view";

export const metadata: Metadata = {
  title: "Import Accounts",
  description: "Upload a Salesforce report export or any CSV file of accounts to score them in the browser.",
};

export default function ImportPage() {
  return <ImportView />;
}
