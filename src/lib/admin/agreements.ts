import { listAgreements } from "@/lib/agreement/records";
import { getTemplate } from "@/lib/agreement/template";

export async function agreementsScreen() {
  const [agreements, template] = await Promise.all([listAgreements(), getTemplate()]);
  return { agreements, hasTemplate: template.body !== "" };
}
