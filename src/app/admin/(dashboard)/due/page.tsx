import { dueScreen } from "@/lib/admin/due";
import { firstLoad } from "@/lib/admin/first";
import { DueScreen } from "./DueScreen";

export const metadata = { title: "Due for deletion" };

export default async function DuePage() {
  return <DueScreen first={await firstLoad("due", dueScreen)} />;
}
