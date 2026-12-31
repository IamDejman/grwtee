"use client";

import { useMemo, useState } from "react";
import { CalendarCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/components/admin/Toast";
import { useFirst } from "@/components/admin/useFirst";
import { Badge, EmptyState, FilterChips, PageHeader, Panel, SearchInput, SkeletonRows, type Tone } from "@/components/admin/ui";
import { Modal } from "@/components/admin/Modal";
import { answer, post } from "@/components/agreement/api";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { formatDateTime } from "@/lib/utils";
import { adminFetch } from "@/lib/adminFetch";
import { firstName } from "@/lib/book/types";
import { adminMessage } from "../agreements/admin";
import { clientMessage } from "../clients/message";
import { BookingDetail } from "./BookingDetail";
import { bookingCity, isUpcoming, lagosSlot, servicesLabel, toCsv, type Booking, type BookingStatus } from "./booking";

/** What a booking can be turned into; the same path in the API and the admin. */
type Started = "agreements" | "clients/records";

const statusTone: Record<BookingStatus, Tone> = {
  pending: "gold",
  contacted: "purple",
  confirmed: "green",
  completed: "neutral",
  cancelled: "red"
};

const statusOptions: { value: BookingStatus; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "contacted", label: "Contacted" },
  { value: "confirmed", label: "Confirmed" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" }
];

/** The server's own words when it sends them, such as the calendar being out of reach. */
async function failureMessage(res: Response, fallback: string): Promise<string> {
  const json = (await res.json().catch(() => ({}))) as { error?: unknown };
  return typeof json.error === "string" ? json.error : fallback;
}

export function BookingsScreen({ first }: { first: Booking[] | null }) {
  const [items, setItems] = useState(first ?? []);
  const [loading, setLoading] = useState(!first);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<BookingStatus | "all" | "upcoming">("all");
  const toast = useToast();
  const [detail, setDetail] = useState<Booking | null>(null);
  const [savingStatus, setSavingStatus] = useState(false);
  const [starting, setStarting] = useState<Started | null>(null);
  const router = useRouter();
  const { confirm, dialog } = useConfirm();

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminFetch("/api/bookings?full=1&limit=200");
      const json = await res.json();
      if (!res.ok) throw new Error("Failed");
      setItems(json.data || []);
    } catch {
      setError("Failed to load bookings.");
    } finally {
      setLoading(false);
    }
  };

  useFirst(first, load);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const byStatus =
      status === "all"
        ? items
        : status === "upcoming"
          ? items.filter((b) => isUpcoming(b)).sort((a, b) => (a.slotStart ?? "").localeCompare(b.slotStart ?? ""))
          : items.filter((b) => b.status === status);
    if (!q) return byStatus;
    return byStatus.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.email.toLowerCase().includes(q) ||
        servicesLabel(b).toLowerCase().includes(q) ||
        bookingCity(b).toLowerCase().includes(q)
    );
  }, [items, query, status]);

  const chips = [
    { value: "all" as const, label: "All", count: items.length },
    { value: "upcoming" as const, label: "Upcoming", count: items.filter((b) => isUpcoming(b)).length },
    ...statusOptions.map((o) => ({ ...o, count: items.filter((b) => b.status === o.value).length }))
  ];

  /** What cancelling a live consultation sets off. Empty when it has no time or the time has passed. */
  const cancelNote = (b: Booking) =>
    b.heldSlot && Date.parse(b.heldSlot) > Date.now()
      ? `${lagosSlot(b.heldSlot)} Lagos time. The calendar event is deleted, Google emails ${firstName(b.name)} a cancellation and the time opens up again.`
      : "";

  const updateStatus = async (b: Booking, next: BookingStatus) => {
    if (next === "cancelled" && b.heldSlot) {
      const ok = await confirm({
        title: `Cancel ${b.name}'s consultation?`,
        body: cancelNote(b) || "The calendar event is deleted.",
        confirmLabel: "Cancel consultation",
        cancelLabel: "Keep it",
        danger: true
      });
      if (!ok) return;
    }
    const id = b.id;
    const fallback = "Couldn't update the status. Try again.";
    setSavingStatus(true);
    setError(null);
    try {
      const res = await adminFetch(`/api/bookings/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next })
      });
      if (!res.ok) {
        toast.error(await failureMessage(res, fallback));
        return;
      }
      const { data } = (await res.json()) as { data: Booking };
      setItems((prev) => prev.map((x) => (x.id === id ? data : x)));
      setDetail((d) => (d && d.id === id ? data : d));
      toast.success(`Marked ${statusOptions.find((o) => o.value === next)?.label.toLowerCase()}.`);
    } catch {
      toast.error(fallback);
    } finally {
      setSavingStatus(false);
    }
  };

  const remove = async (b: Booking) => {
    const ok = await confirm({
      title: `Delete ${b.name}'s booking?`,
      body: `${cancelNote(b)} This can't be undone.`.trim(),
      confirmLabel: "Delete",
      danger: true
    });
    if (!ok) return;
    const id = b.id;
    const fallback = "Couldn't delete the booking. Try again.";
    setLoading(true);
    setError(null);
    try {
      const res = await adminFetch(`/api/bookings/${id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error(await failureMessage(res, fallback));
        return;
      }
      setItems((prev) => prev.filter((x) => x.id !== id));
      setDetail(null);
      toast.success("Booking deleted.");
    } catch {
      toast.error(fallback);
    } finally {
      setLoading(false);
    }
  };

  const startFrom = async (b: Booking, what: Started) => {
    setStarting(what);
    try {
      const { data } = await answer<{ data: { id: string } }>(adminFetch(`/api/admin/${what}`, post({ bookingId: b.id })));
      router.push(`/admin/${what}/${data.id}`);
    } catch (err) {
      toast.error(what === "agreements" ? adminMessage(err) : clientMessage(err));
      setStarting(null);
    }
  };

  const exportCsv = () => {
    const csv = toCsv(filtered);
    // Excel needs the byte order mark to show ₦.
    const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `grwtee-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const statusPill = (b: Booking) => (
    <Badge tone={statusTone[b.status]}>
      {statusOptions.find((o) => o.value === b.status)?.label ?? b.status}
    </Badge>
  );

  async function openDetail(b: Booking) {
    try {
      const res = await adminFetch(`/api/bookings/${b.id}`);
      const json = await res.json();
      if (res.ok && json.data) setDetail(json.data);
      else setDetail(b);
    } catch {
      setDetail(b);
    }
  }

  return (
    <div>
      <PageHeader
        title="Bookings"
        actions={
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={loading || !filtered.length}>
            Export CSV
          </Button>
        }
      />

      {error ? (
        <p className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <FilterChips label="Filter by status" value={status} options={chips} onChange={setStatus} />
        <div className="lg:w-72 lg:shrink-0">
          <SearchInput label="Search bookings" placeholder="Search name, email, service, city…" value={query} onChange={setQuery} />
        </div>
      </div>

      <Panel className="!p-0 sm:!p-0">
        {loading && !items.length ? (
          <div className="p-5">
            <SkeletonRows />
          </div>
        ) : !filtered.length ? (
          <EmptyState icon={CalendarCheck} title={items.length ? "No bookings match." : "No booking requests yet."} />
        ) : (
          <>
            {/* Phones: one card per booking. */}
            <ul className="divide-y divide-atelier-border/70 xl:hidden">
              {filtered.map((b) => (
                <li key={b.id}>
                  <button type="button" onClick={() => openDetail(b)} className="block w-full px-4 py-4 text-left active:bg-atelier-canvas">
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0 font-medium text-atelier-ink [overflow-wrap:anywhere]">{b.name}</span>
                      {statusPill(b)}
                    </span>
                    <span className="mt-1 block text-sm text-atelier-muted">{servicesLabel(b)}</span>
                    {b.slotStart ? (
                      <span className="mt-1 block text-sm tabular-nums text-atelier-ink">{lagosSlot(b.slotStart)} Lagos</span>
                    ) : null}
                    <span className="mt-1 block text-xs text-atelier-faint">{formatDateTime(b.createdAt)}</span>
                  </button>
                </li>
              ))}
            </ul>

            <div className="hidden px-6 pb-2 pt-5 xl:block">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Client</th>
                    <th>Service</th>
                    <th>Consultation (Lagos)</th>
                    <th>Status</th>
                    <th className="text-right">Received</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((b) => (
                    <tr key={b.id} className="cursor-pointer" onClick={() => openDetail(b)}>
                      <td>
                        <button type="button" className="text-left font-medium text-atelier-ink hover:text-purple-dark"
                          onClick={(e) => {
                            e.stopPropagation();
                            void openDetail(b);
                          }}
                        >
                          {b.name}
                        </button>
                        <p className="text-xs text-atelier-faint [overflow-wrap:anywhere]">{b.email}</p>
                      </td>
                      <td className="text-atelier-muted">{servicesLabel(b)}</td>
                      <td className="whitespace-nowrap tabular-nums text-atelier-muted">{b.slotStart ? lagosSlot(b.slotStart) : "-"}</td>
                      <td>{statusPill(b)}</td>
                      <td className="whitespace-nowrap text-right tabular-nums text-atelier-muted">{formatDateTime(b.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>

      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail?.name}>
        {detail ? (
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {statusPill(detail)}
              <span className="text-sm text-atelier-muted">{servicesLabel(detail)}</span>
            </div>
            <BookingDetail booking={detail} />
            <div className="mt-6 flex flex-col gap-4 border-t border-atelier-border pt-5 sm:flex-row sm:items-end sm:justify-between">
              <div className="sm:w-44">
                <Select
                  label="Status"
                  value={detail.status}
                  disabled={savingStatus || (detail.status === "cancelled" && detail.slotStart !== null)}
                  options={statusOptions}
                  onChange={(e) => void updateStatus(detail, e.target.value as BookingStatus)}
                />
              </div>
              <div className="flex flex-wrap gap-2 sm:justify-end">
                <Button variant="ghost" size="sm" className="!text-red-600 hover:!bg-red-50" onClick={() => void remove(detail)} loading={loading}>
                  Delete booking
                </Button>
                <Button variant="outline" size="sm" onClick={() => void startFrom(detail, "clients/records")} loading={starting === "clients/records"} disabled={starting !== null}>
                  Client record
                </Button>
                <Button variant="outline" size="sm" onClick={() => void startFrom(detail, "agreements")} loading={starting === "agreements"} disabled={starting !== null}>
                  Create agreement
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
      {dialog}
    </div>
  );
}
