import { firstLoad } from "@/lib/admin/first";
import { subscribersScreen } from "@/lib/admin/subscribers";
import { MailingListScreen } from "./MailingListScreen";

export const metadata = { title: "Mailing list" };

export default async function MailingListPage() {
  return <MailingListScreen first={await firstLoad("mailing list", () => subscribersScreen())} />;
}
