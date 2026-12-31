"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useToast } from "@/components/admin/Toast";
import { useFirst } from "@/components/admin/useFirst";
import { EmptyState, FilterChips, PageHeader, Panel, RowAction, SkeletonRows } from "@/components/admin/ui";
import { answer, codeOf, messageOf, post } from "@/components/agreement/api";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { adminFetch } from "@/lib/adminFetch";
import { KEEP_MONTHS, type DueGroup, type DueKind, type DueRow } from "@/lib/due/rules";
import { DeleteSigned, type Given } from "../agreements/[id]/Credentials";
import { formatDay } from "../bookings/booking";

type Due = { rows: DueRow[]; mfa: boolean };
type Answer = { data: Due };

const groups: { value: DueGroup; label: string; empty: string }[] = [
  { value: "now", label: "Due now", empty: "Nothing is due." },
  { value: "soon", label: "Next 30 days", empty: "Nothing is due in the next 30 days." },
  { value: "kept", label: "Kept", empty: "Nothing is being kept." }
];

const booking = { title: "Delete this booking?", also: "Any calendar event goes too. " };
const deleting: Record<DueKind, { title: string; also: string }> = {
  booking,
  december: booking,
  agreement: { title: "Delete this agreement?", also: "" },
  client: { title: "Delete this client record?", also: "Their looks and sessions go too. " }
};
const pages: Partial<Record<DueKind, string>> = { agreement: "/admin/agreements", client: "/admin/clients/records" };

const keyOf = (row: DueRow) => `${row.kind}:${row.id}`;
/** Without `rows` the change went through but the list couldn't be read again, so only that row goes. */
type Changed = { data: { rows: DueRow[] | null } };
const load = async () => (await answer<Answer>(adminFetch("/api/admin/due"))).data;

export function DueScreen({ first }: { first: Due | null }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [rows, setRows] = useState(first?.rows ?? null);
  const [mfa, setMfa] = useState(first?.mfa ?? false);
  const [error, setError] = useState<string | null>(null);
  const [group, setGroup] = useState<DueGroup>("now");
  const [busy, setBusy] = useState<string | null>(null);
  const [signed, setSigned] = useState<DueRow | null>(null);

  useFirst(first, () =>
    load()
      .then((data) => {
        setRows(data.rows);
        setMfa(data.mfa);
      })
      .catch((err: unknown) => setError(messageOf(err)))
  );

  const send = async (row: DueRow, action: "delete" | "keep" | "put_back", given?: Given) => {
    try {
      const { data } = await answer<Changed>(adminFetch("/api/admin/due", post({ kind: row.kind, id: row.id, action, ...given })));
      setRows((all) => data.rows ?? (all && all.filter((r) => keyOf(r) !== keyOf(row))));
    } catch (err) {
      if (codeOf(err) === "changed") await load().then((data) => setRows(data.rows), () => undefined);
      throw err;
    }
  };

  const act = async (row: DueRow, action: "delete" | "keep" | "put_back", done: string) => {
    if (busy) return;
    setBusy(keyOf(row));
    try {
      await send(row, action);
      toast.success(done);
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (row: DueRow) => {
    if (row.signed) return setSigned(row);
    const sure = await confirm({
      title: deleting[row.kind].title,
      body: `${row.name}, ${row.what}. ${deleting[row.kind].also}You can't undo this.`,
      confirmLabel: "Delete",
      danger: true
    });
    if (sure) await act(row, "delete", "Deleted");
  };

  const removeSigned = async (row: DueRow, given: Given) => {
    await send(row, "delete", given);
    toast.success("Deleted");
  };

  const all = rows ?? [];
  const shown = all.filter((row) => row.group === group);
  const kept = group === "kept";

  const nameOf = (row: DueRow) =>
    pages[row.kind] ? (
      <Link href={`${pages[row.kind]}/${row.id}`} className="font-medium text-atelier-ink underline underline-offset-4 [overflow-wrap:anywhere] hover:no-underline max-lg:-my-2.5 max-lg:inline-block max-lg:py-2.5">
        {row.name || "No name yet"}
      </Link>
    ) : (
      <span className="font-medium text-atelier-ink [overflow-wrap:anywhere]">{row.name}</span>
    );

  const actions = (row: DueRow, className?: string) => {
    const props = { disabled: busy !== null, className };
    return kept ? (
      <RowAction {...props} onClick={() => act(row, "put_back", "Put back on the list")}>
        Put back
      </RowAction>
    ) : (
      <>
        <RowAction {...props} onClick={() => act(row, "keep", `Kept for ${KEEP_MONTHS} more months`)}>
          Keep {KEEP_MONTHS} months
        </RowAction>
        <RowAction {...props} danger onClick={() => remove(row)}>
          Delete
        </RowAction>
      </>
    );
  };

  return (
    <>
      <PageHeader title="Due for deletion" />
      {error ? (
        <p className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {all.length ? (
        <div className="mb-4">
          <FilterChips
            label="Filter by when it's due"
            value={group}
            onChange={setGroup}
            options={groups.map(({ value, label }) => ({ value, label, count: all.filter((row) => row.group === value).length }))}
          />
        </div>
      ) : null}
      {error ? null : (
        <Panel className="!p-0 sm:!p-0">
          {!rows ? (
            <div className="p-5">
              <SkeletonRows />
            </div>
          ) : !shown.length ? (
            <EmptyState icon={Trash2} title={groups.find((g) => g.value === group)!.empty} />
          ) : (
            <>
              <ul className="divide-y divide-atelier-border/70 xl:hidden">
                {shown.map((row) => (
                  <li key={keyOf(row)} className="px-4 pb-2 pt-4 text-sm text-atelier-muted">
                    <p className="text-base">{nameOf(row)}</p>
                    <p className="mt-1">{row.what}</p>
                    <p>Finished {formatDay(row.lastDay)}</p>
                    <p>
                      {kept ? "Kept until" : "Due"} {formatDay(row.dueOn)}
                    </p>
                    <div className="-ml-2.5 mt-1 flex gap-2">{actions(row, "min-h-11")}</div>
                  </li>
                ))}
              </ul>
              <div className="hidden px-6 pb-2 pt-5 xl:block">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Client</th>
                      <th>What</th>
                      <th>Finished</th>
                      <th>{kept ? "Kept until" : "Due"}</th>
                      <th>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((row) => (
                      <tr key={keyOf(row)}>
                        <td>{nameOf(row)}</td>
                        <td>{row.what}</td>
                        <td className="whitespace-nowrap">{formatDay(row.lastDay)}</td>
                        <td className="whitespace-nowrap">{formatDay(row.dueOn)}</td>
                        <td className="whitespace-nowrap text-right">{actions(row)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Panel>
      )}
      {signed ? <DeleteSigned name={signed.name} mfa={mfa} onConfirm={(given) => removeSigned(signed, given)} onClose={() => setSigned(null)} /> : null}
      {dialog}
    </>
  );
}
