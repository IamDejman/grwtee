import "@fontsource-variable/cormorant-garamond/wght-italic.css";
import { Loader } from "./Loader";

export const metadata = { title: "Client" };

export default async function ClientRecordPage({
  params,
  searchParams
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const [{ id }, { tab }] = await Promise.all([params, searchParams]);
  return <Loader key={id} id={id} tab={typeof tab === "string" ? tab : ""} />;
}
