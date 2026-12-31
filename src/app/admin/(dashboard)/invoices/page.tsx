import { invoicesScreen } from "@/lib/admin/invoices";
import { firstLoad } from "@/lib/admin/first";
import { InvoicesScreen } from "./InvoicesScreen";

export const metadata = { title: "Invoices" };

export default async function InvoicesPage() {
  return <InvoicesScreen first={await firstLoad("invoices", invoicesScreen)} />;
}
