import "@fontsource-variable/cormorant-garamond/wght-italic.css";
import { firstLoad } from "@/lib/admin/first";
import { templateView } from "@/lib/agreement/template";
import { TemplateScreen } from "./TemplateScreen";

export const metadata = { title: "Agreement and rate card" };

export default async function TemplatePage() {
  return <TemplateScreen first={await firstLoad("agreement template", templateView)} />;
}
