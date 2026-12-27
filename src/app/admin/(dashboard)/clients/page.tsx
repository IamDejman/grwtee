import { AppClients } from "./AppClients";
import { RecordsList } from "./RecordsList";

export const metadata = { title: "Clients" };

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ view?: string | string[] }> }) {
  return (await searchParams).view === "app" ? <AppClients /> : <RecordsList />;
}
