import { firstLoad } from "@/lib/admin/first";
import { countConfirmed } from "@/lib/admin/subscribers";
import { NewBroadcastScreen } from "./NewBroadcastScreen";

export const metadata = { title: "New broadcast" };

export default async function NewBroadcastPage() {
  return <NewBroadcastScreen first={await firstLoad("new broadcast", countConfirmed)} />;
}
