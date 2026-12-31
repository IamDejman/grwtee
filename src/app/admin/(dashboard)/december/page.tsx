import { decemberScreen } from "@/lib/admin/december";
import { firstLoad } from "@/lib/admin/first";
import { DecemberScreen } from "./DecemberScreen";

export const metadata = { title: "Lagos in December" };

export default async function DecemberPage() {
  return <DecemberScreen first={await firstLoad("december", decemberScreen)} />;
}
