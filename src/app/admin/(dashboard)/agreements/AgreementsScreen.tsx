"use client";

import { FileSignature } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Badge, EmptyState, FilterChips, PageHeader, Panel, SearchInput, SkeletonRows } from "@/components/admin/ui";
import { useFirst } from "@/components/admin/useFirst";
import { answer, post } from "@/components/agreement/api";
import { Button, ButtonLink } from "@/components/ui/Button";
import { adminFetch } from "@/lib/adminFetch";
import type { AdminRow, Status } from "@/lib/agreement/flow";
import { formatDateTime } from "@/lib/utils";
import { adminMessage, statusLabel, statusTone } from "./admin";

const filters: { value: Status | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "draft", label: "Drafts" },
  { value: "sent", label: "Waiting" },
  { value: "completed", label: "Signed" },
  { value: "cancelled", label: "Cancelled" }
];

type List = { agreements: AdminRow[]; hasTemplate: boolean };

export function AgreementsScreen({ first }: { first: List | null }) {
  const router = useRouter();
  const [list, setList] = useState(first);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Status | "all">("all");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);

  useFirst(first, () =>
    answer<{ data: List }>(adminFetch("/api/admin/agreements"))
      .then(({ data }) => setList(data))
      .catch((err: unknown) => setError(adminMessage(err)))
  );

  const create = async () => {
    setCreating(true);
    setError(null);
    try {
      const { data } = await answer<{ data: { id: string } }>(adminFetch("/api/admin/agreements", post({})));
      router.push(`/admin/agreements/${data.id}`);
    } catch (err) {
      setError(adminMessage(err));
      setCreating(false);
    }
  };

  const all = useMemo(() => list?.agreements ?? [], [list]);
  const shown = all.filter(
    (row) => (filter === "all" || row.status === filter) && row.clientName.toLowerCase().includes(query.trim().toLowerCase())
  );
  const open = (id: string) => router.push(`/admin/agreements/${id}`);
  const nameOf = (row: AdminRow) => row.clientName || "No name yet";

  return (
    <>
      <PageHeader
        title="Agreements"
        actions={
          list?.hasTemplate ? (
            <>
              <ButtonLink href="/admin/agreements/template" variant="ghost" size="sm">
                Agreement and rate card
              </ButtonLink>
              <Button size="sm" loading={creating} onClick={create}>
                New agreement
              </Button>
            </>
          ) : null
        }
      />
      {error ? (
        <p className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {all.length ? (
        <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <FilterChips
            label="Filter agreements"
            value={filter}
            onChange={setFilter}
            options={filters.map((f) => ({ ...f, count: f.value === "all" ? all.length : all.filter((row) => row.status === f.value).length }))}
          />
          <div className="lg:w-72 lg:shrink-0">
            <SearchInput label="Search agreements" placeholder="Search by client" value={query} onChange={setQuery} />
          </div>
        </div>
      ) : null}
      <Panel className="!p-0 sm:!p-0">
        {!list ? (
          error ? null : (
            <div className="p-5">
              <SkeletonRows />
            </div>
          )
        ) : !list.hasTemplate ? (
          <EmptyState
            icon={FileSignature}
            title="Add your agreement to start."
            action={
              <ButtonLink href="/admin/agreements/template" size="sm">
                Add your agreement
              </ButtonLink>
            }
          />
        ) : !shown.length ? (
          <EmptyState icon={FileSignature} title={all.length ? "No agreements match." : "No agreements yet."} />
        ) : (
          <>
            <ul className="divide-y divide-atelier-border/70 xl:hidden">
              {shown.map((row) => (
                <li key={row.id}>
                  <button type="button" onClick={() => open(row.id)} className="block w-full px-4 py-4 text-left active:bg-atelier-canvas">
                    <span className="block font-medium text-atelier-ink [overflow-wrap:anywhere]">{nameOf(row)}</span>
                    <span className="mt-2 flex items-center justify-between gap-3 text-sm text-atelier-muted">
                      <Badge tone={statusTone[row.status]}>{statusLabel(row)}</Badge>
                      {row.signed} of {row.signers} signed
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="hidden px-6 pb-2 pt-5 xl:block">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Client</th>
                    <th>Status</th>
                    <th>Signed</th>
                    <th>Last change</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <button type="button" onClick={() => open(row.id)} className="text-left font-medium text-atelier-ink underline-offset-4 hover:underline">
                          {nameOf(row)}
                        </button>
                      </td>
                      <td>
                        <Badge tone={statusTone[row.status]}>{statusLabel(row)}</Badge>
                      </td>
                      <td className="tabular-nums">
                        {row.signed} of {row.signers}
                      </td>
                      <td className="whitespace-nowrap">{formatDateTime(row.updatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>
    </>
  );
}
