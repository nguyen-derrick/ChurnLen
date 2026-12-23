import Link from "next/link";
import { IconUpload } from "@/components/bits";
import { PriorityMap, Reasons } from "@/components/charts";
import { SaveFirst } from "@/components/save-first";
import { AboutTool, Intro } from "@/components/shell";
import { AccountsPreview } from "@/components/views/accounts-preview";

export default function OverviewPage() {
  return (
    <>
      <Intro
        title="See Which Customers May Leave, and Why"
        actions={
          <Link href="/import" className="s-btn s-btn-main">
            <IconUpload />
            Import Accounts
          </Link>
        }
      >
        A customer health dashboard that finds the accounts most likely to leave, explains why and suggests the next
        step.
      </Intro>
      <SaveFirst />
      <div className="mt-5 grid gap-5 lg:grid-cols-[1.55fr_1fr]">
        <PriorityMap />
        <Reasons />
      </div>
      <AccountsPreview />
      <AboutTool
        steps={[
          ["Import", "Upload a Salesforce report, or explore the sample data."],
          ["Score", "Five signals, from logins to payments, add up to one health score."],
          ["Act", "Start with the largest accounts at risk, each with a next step."],
        ]}
        tools={["Salesforce", "CRM Data", "Churn Risk", "Health Scoring", "Customer Retention"]}
      />
    </>
  );
}
