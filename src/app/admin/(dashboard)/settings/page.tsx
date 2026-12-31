import Link from "next/link";
import { PageHeader } from "@/components/admin/ui";
import { BusinessSettings } from "@/components/admin/settings/BusinessSettings";
import { AccountSettings } from "@/components/admin/settings/AccountSettings";
import { SettingsTabs } from "@/components/admin/settings/SettingsTabs";
import { PaymentAccountsManager } from "@/components/admin/PaymentAccountsManager";
import { EnvSettingsPanel } from "@/components/admin/EnvSettingsPanel";

export const metadata = { title: "Settings" };

const TABS = [
  { id: "business", label: "Business" },
  { id: "payments", label: "Payments" },
  { id: "account", label: "Account & sign-in" },
  { id: "advanced", label: "Advanced" }
] as const;

type TabId = (typeof TABS)[number]["id"];

export default async function AdminSettingsPage({
  searchParams
}: {
  searchParams: Promise<{ tab?: string; setup?: string }>;
}) {
  const { tab, setup } = await searchParams;
  const active: TabId = TABS.find((t) => t.id === tab)?.id ?? "business";

  return (
    <div>
      <PageHeader title="Settings" />
      {setup === "mfa" ? (
        <p className="mb-6 rounded-xl bg-gold/10 px-4 py-3 text-sm text-[#8A6420]" role="status">
          Turn on two-step sign-in below to keep using the dashboard. It protects the business and your clients&apos;
          details if your password is ever stolen. Once it&apos;s on,{" "}
          <Link href="/admin/dashboard" className="font-medium underline underline-offset-2">
            go to the dashboard
          </Link>
          .
        </p>
      ) : null}
      <SettingsTabs tabs={TABS} active={active} />

      {active === "business" ? <BusinessSettings /> : null}
      {active === "payments" ? <PaymentAccountsManager /> : null}
      {active === "account" ? <AccountSettings /> : null}
      {active === "advanced" ? <EnvSettingsPanel /> : null}
    </div>
  );
}
