import Link from "next/link";
import { PageHeader } from "@/components/admin/ui";

const views = [
  { value: "records", label: "Records", href: "/admin/clients" },
  { value: "app", label: "In the app", href: "/admin/clients?view=app" }
] as const;

/** The two lists of clients: the records the stylist keeps, and whoever writes in the mobile app. */
export function ClientsHeader({
  view,
  actions,
  children
}: {
  view: (typeof views)[number]["value"];
  actions?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <>
      <PageHeader title="Clients" actions={actions} />
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <nav aria-label="Clients" className="flex gap-2">
          {views.map(({ value, label, href }) => (
            <Link
              key={value}
              href={href}
              aria-current={value === view ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm transition md:min-h-9 ${
                value === view
                  ? "bg-atelier-ink text-white"
                  : "bg-white text-atelier-muted ring-1 ring-inset ring-atelier-border hover:text-atelier-ink"
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>
        {children}
      </div>
    </>
  );
}
