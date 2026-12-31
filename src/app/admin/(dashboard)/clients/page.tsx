import { recordsScreen } from "@/lib/admin/clients";
import { firstLoad } from "@/lib/admin/first";
import { AppClients } from "./AppClients";
import { RecordsList } from "./RecordsList";

export const metadata = { title: "Clients" };

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ view?: string | string[] }> }) {
  if ((await searchParams).view === "app") return <AppClients />;
  return <RecordsList first={await firstLoad("clients", recordsScreen)} />;
}
