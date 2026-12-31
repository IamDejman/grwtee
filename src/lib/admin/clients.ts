import { listRecords, listSuggestions } from "@/lib/clients/service";

/** Every client with a record, and who could have one. */
export async function recordsScreen() {
  const [records, suggestions] = await Promise.all([listRecords(), listSuggestions()]);
  return { records, suggestions };
}
