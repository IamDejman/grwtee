"use client";

import { Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { EmptyState, Panel, SearchInput, SkeletonRows } from "@/components/admin/ui";
import { answer } from "@/components/agreement/api";
import { Button } from "@/components/ui/Button";
import { adminFetch } from "@/lib/adminFetch";
import { dayInMonth, timeOf, today } from "@/lib/clients/days";
import type { RecordRow, Suggestion } from "@/lib/clients/types";
import { ClientsHeader } from "./ClientsHeader";
import { clientMessage } from "./message";
import { NewClient } from "./NewClient";

type List = { records: RecordRow[]; suggestions: Suggestion[] };

export function RecordsList() {
  const [list, setList] = useState<List | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    let current = true;
    answer<{ data: List }>(adminFetch("/api/admin/clients/records"))
      .then(({ data }) => current && setList(data))
      .catch((err: unknown) => current && setError(clientMessage(err)));
    return () => {
      current = false;
    };
  }, []);

  const records = list?.records ?? [];
  const wanted = query.trim().toLowerCase();
  const shown = records.filter((r) => `${r.name} ${r.email ?? ""}`.toLowerCase().includes(wanted));
  const add = (
    <Button size="sm" className="min-h-11" onClick={() => setAdding(true)}>
      New client
    </Button>
  );

  return (
    <>
      <ClientsHeader view="records" actions={records.length ? add : null}>
        {records.length ? (
          <div className="md:w-72">
            <SearchInput label="Search clients" placeholder="Search by name or email" value={query} onChange={setQuery} />
          </div>
        ) : null}
      </ClientsHeader>
      {error ? (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">
          {error}
        </p>
      ) : (
        <Panel className="!p-0 sm:!p-0">
          {!list ? (
            <div className="p-5">
              <SkeletonRows />
            </div>
          ) : !shown.length ? (
            <EmptyState icon={Users} title={records.length ? "No clients match." : "No client records yet."} action={records.length ? null : add} />
          ) : (
            <>
              <ul className="divide-y divide-atelier-border/70 xl:hidden">
                {shown.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`/admin/clients/records/${r.id}`}
                      className="flex items-baseline justify-between gap-4 px-4 py-4 active:bg-atelier-canvas"
                    >
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        <span className="font-medium text-atelier-ink">{r.name}</span>
                        {r.next ? <span className="block text-sm text-atelier-muted">Session {shortly(r.next)}</span> : null}
                      </span>
                      <span className="shrink-0 text-sm tabular-nums text-atelier-muted">{lookCount(r.looks)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="hidden px-6 pb-2 pt-5 xl:block">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Client</th>
                      <th>Email</th>
                      <th>Next session</th>
                      <th>Looks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <Link href={`/admin/clients/records/${r.id}`} className="font-medium text-atelier-ink underline-offset-4 hover:underline">
                            {r.name}
                          </Link>
                        </td>
                        <td className="text-atelier-muted [overflow-wrap:anywhere]">{r.email ?? "-"}</td>
                        <td className="whitespace-nowrap tabular-nums">{r.next ? shortly(r.next) : "-"}</td>
                        <td className="tabular-nums">{r.looks || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Panel>
      )}
      {adding && list ? <NewClient suggestions={list.suggestions} onClose={() => setAdding(false)} /> : null}
    </>
  );
}

/** "28 December, 10 AM". */
function shortly(moment: string): string {
  const at = new Date(moment);
  return `${dayInMonth(today(at))}, ${timeOf(at)}`;
}

const lookCount = (n: number) => (n ? `${n} ${n === 1 ? "look" : "looks"}` : "No looks yet");
