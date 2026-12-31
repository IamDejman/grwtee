import { firstLoad } from "@/lib/admin/first";
import { waitlistScreen } from "@/lib/admin/waitlist";
import { WaitlistScreen } from "./WaitlistScreen";

export const metadata = { title: "Inner Circle waitlist" };

export default async function WaitlistPage() {
  return <WaitlistScreen first={await firstLoad("waitlist", () => waitlistScreen())} />;
}
