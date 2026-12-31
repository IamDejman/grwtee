import { agreementsScreen } from "@/lib/admin/agreements";
import { firstLoad } from "@/lib/admin/first";
import { AgreementsScreen } from "./AgreementsScreen";

export const metadata = { title: "Agreements" };

export default async function AgreementsPage() {
  return <AgreementsScreen first={await firstLoad("agreements", agreementsScreen)} />;
}
