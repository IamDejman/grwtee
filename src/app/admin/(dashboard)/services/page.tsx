import { listServices } from "@/lib/admin/services";
import { firstLoad } from "@/lib/admin/first";
import { ServicesScreen } from "./ServicesScreen";

export const metadata = { title: "Services" };

export default async function ServicesPage() {
  return <ServicesScreen first={await firstLoad("services", () => listServices())} />;
}
