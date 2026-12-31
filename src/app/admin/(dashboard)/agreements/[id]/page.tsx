import "@fontsource-variable/cormorant-garamond/wght-italic.css";
import { firstLoad } from "@/lib/admin/first";
import { adminView } from "@/lib/agreement/records";
import { AgreementScreen } from "./AgreementScreen";

export const metadata = { title: "Agreement" };

export default async function AgreementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AgreementScreen key={id} id={id} first={await firstLoad("agreement", (adminId) => adminView(id, adminId))} />;
}
