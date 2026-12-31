import Link from "next/link";
import { ArrowUpRight, CalendarCheck, ChevronRight, Flag, Inbox, MessageSquare, Receipt, Sparkles, Trash2, UserCheck, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getStylistId } from "@/lib/stylist-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { CLOSED_STATUSES } from "@/lib/book/booking";
import { getModerationCounts } from "@/lib/stylist-moderation";
import { ACTIVE, decemberEnabled } from "@/lib/december/booking";
import { getSettings } from "@/lib/december/settings";
import { formatSlot, whatsappLink } from "@/lib/december/format";
import { listDue } from "@/lib/due/service";
import { computeTotals, currencySymbol, parseItems } from "@/lib/invoice-totals";
import { Badge, EmptyState, Panel, Stat, type Tone } from "@/components/admin/ui";
import { servicesLabel } from "../bookings/booking";

export const dynamic = "force-dynamic";

const LAGOS = "Africa/Lagos";
// A call still shows as "next" until it is 30 minutes in, matching the December page.
const CALL_GRACE_MS = 30 * 60_000;

const enquiryStatus: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "Pending", tone: "gold" },
  contacted: { label: "Contacted", tone: "purple" },
  confirmed: { label: "Confirmed", tone: "green" },
  completed: { label: "Completed", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "red" }
};

// The app's data service is retried for about 7 seconds when it's down. The dashboard goes on without it sooner.
const APP_DATA_WAIT_MS = 2500;

/** One failing source, or one slower than `waitMs`, shouldn't take the whole dashboard down. */
async function safe<T>(label: string, work: () => Promise<T>, fallback: T, waitMs?: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooSlow = new Promise<never>((_resolve, reject) => {
    if (waitMs) timer = setTimeout(() => reject(new Error(`No answer in ${waitMs} ms`)), waitMs);
  });
  try {
    return await Promise.race([work(), tooSlow]);
  } catch (err) {
    console.error(`[Dashboard] ${label} failed`, err);
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}

const wholeMoney = (amount: number, currency: string) => `${currencySymbol(currency)}${Math.round(amount).toLocaleString("en-US")}`;

const lagosDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: LAGOS }).format(d);

function greeting(now: Date) {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: LAGOS }).format(now));
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

async function unreadMessages(): Promise<number> {
  const stylistId = await getStylistId();
  if (!stylistId) return 0;
  const admin = createAdminClient();
  const { data: convs, error } = await admin.from("conversations").select("id").eq("stylist_id", stylistId);
  if (error) throw error;
  if (!convs?.length) return 0;
  const { count, error: countError } = await admin
    .from("messages")
    .select("id", { count: "exact", head: true })
    .in("conversation_id", convs.map((c) => c.id))
    .neq("sender_id", stylistId)
    .eq("is_read", false);
  if (countError) throw countError;
  return count ?? 0;
}

async function owed(now: Date) {
  const invoices = await prisma.invoice.findMany({ where: { status: "unpaid" }, select: { currency: true, items: true, dueDate: true } });
  const today = now.toISOString().slice(0, 10);
  const totals = { NGN: 0, USD: 0, overdue: 0 };
  for (const inv of invoices) {
    const total = computeTotals(parseItems(inv.items)).total;
    if (inv.currency === "USD") totals.USD += total;
    else totals.NGN += total;
    if (inv.dueDate.toISOString().slice(0, 10) < today) totals.overdue += 1;
  }
  return totals;
}

async function december(now: Date) {
  const since = new Date(now.getTime() - CALL_GRACE_MS);
  const [active, settings] = await Promise.all([
    prisma.decemberBooking.findMany({
      where: { status: { in: ACTIVE } },
      orderBy: { slotStart: "asc" },
      select: { id: true, name: true, status: true, slotStart: true, meetUrl: true, whatsapp: true }
    }),
    getSettings()
  ]);
  const ahead = active.filter((c) => c.slotStart >= since);
  return {
    calls: ahead.slice(0, 5),
    awaitingPayment: ahead.filter((c) => c.status !== "paid").length,
    booked: active.length,
    capacity: settings.capacity
  };
}

/** Consultations booked on /book. heldSlot is only set while one is live. */
function consultations(now: Date) {
  return prisma.bookingRequest.findMany({
    where: { heldSlot: { gte: new Date(now.getTime() - CALL_GRACE_MS) }, status: { notIn: CLOSED_STATUSES } },
    orderBy: { heldSlot: "asc" },
    select: { id: true, name: true, phone: true, service: true, services: true, callVia: true, slotStart: true, meetUrl: true },
    take: 5
  });
}

function AttentionRow({ href, icon: Icon, children, count }: { href: string; icon: LucideIcon; children: React.ReactNode; count: number }) {
  return (
    <li>
      <Link
        href={href}
        className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-atelier-canvas sm:px-6"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold/15 text-[#8A6420]">
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1 text-sm text-atelier-ink">
          <span className="font-semibold tabular-nums">{count}</span> {children}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-atelier-faint" aria-hidden />
      </Link>
    </li>
  );
}

const pillLink =
  "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-medium text-purple-dark transition hover:bg-atelier-lavender";

export default async function DashboardPage() {
  const now = new Date();
  const showDecember = decemberEnabled();

  const [dec, booked, money, newEnquiries, enquiries, unread, subscribers, due, moderation] = await Promise.all([
    showDecember ? safe("December", () => december(now), null) : Promise.resolve(null),
    safe("Consultations", () => consultations(now), null),
    safe("Invoices", () => owed(now), null),
    safe("Enquiry count", () => prisma.bookingRequest.count({ where: { status: "pending" } }), 0),
    safe(
      "Enquiries",
      () =>
        prisma.bookingRequest.findMany({
          orderBy: { createdAt: "desc" },
          select: { id: true, name: true, service: true, services: true, status: true, createdAt: true },
          take: 5
        }),
      []
    ),
    safe("Messages", unreadMessages, 0, APP_DATA_WAIT_MS),
    safe("Subscribers", () => prisma.subscriber.count({ where: { status: "confirmed" } }), null),
    safe("Due for deletion", async () => (await listDue(now)).filter((row) => row.group === "now").length, 0),
    safe("App moderation", getModerationCounts, { signups: 0, reports: 0 }, APP_DATA_WAIT_MS)
  ]);

  const today = lagosDay(now);
  const tomorrow = lagosDay(new Date(now.getTime() + 86_400_000));
  const dayLabel = (d: Date) => {
    const key = lagosDay(d);
    return key === today
      ? "Today"
      : key === tomorrow
        ? "Tomorrow"
        : new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: LAGOS }).format(d);
  };

  const calls = [
    ...(dec?.calls ?? []).map((c) => ({
      ...c,
      href: "/admin/december",
      detail: <Badge tone={c.status === "paid" ? "green" : "gold"}>{c.status === "paid" ? "Paid" : "Awaiting payment"}</Badge>
    })),
    ...(booked ?? []).flatMap((c) =>
      c.slotStart
        ? [{
            ...c,
            slotStart: c.slotStart,
            whatsapp: c.callVia === "whatsapp" ? c.phone : null,
            href: "/admin/bookings",
            detail: <p className="truncate text-sm text-atelier-muted">{servicesLabel(c)}</p>
          }]
        : []
    )
  ]
    .sort((a, b) => a.slotStart.getTime() - b.slotStart.getTime())
    .slice(0, 5);
  const callsFailed = !booked || (showDecember && !dec);

  const attention = [
    { href: "/admin/bookings", icon: Inbox, count: newEnquiries, text: newEnquiries === 1 ? "new enquiry to reply to" : "new enquiries to reply to" },
    {
      href: "/admin/december",
      icon: Wallet,
      count: dec?.awaitingPayment ?? 0,
      text: dec?.awaitingPayment === 1 ? "December client hasn't paid yet" : "December clients haven't paid yet"
    },
    { href: "/admin/invoices", icon: Receipt, count: money?.overdue ?? 0, text: money?.overdue === 1 ? "invoice is overdue" : "invoices are overdue" },
    { href: "/admin/messages", icon: MessageSquare, count: unread, text: unread === 1 ? "unread message" : "unread messages" },
    {
      href: "/admin/approvals",
      icon: UserCheck,
      count: moderation.signups,
      text: moderation.signups === 1 ? "new app sign-up to approve" : "new app sign-ups to approve"
    },
    { href: "/admin/reports", icon: Flag, count: moderation.reports, text: moderation.reports === 1 ? "report to review" : "reports to review" },
    { href: "/admin/due", icon: Trash2, count: due, text: due === 1 ? "client record is due for deletion" : "client records are due for deletion" }
  ].filter((a) => a.count > 0);

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-cormorant text-3xl font-medium leading-tight text-atelier-ink sm:text-4xl">{greeting(now)}</h1>
        <p className="mt-1 text-sm text-atelier-muted">
          {new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: LAGOS }).format(now).replace(",", "")}
        </p>
      </div>

      <Panel className="mb-6 !p-0 sm:!p-0">
        <h2 className="px-4 pt-4 font-cormorant text-2xl font-medium text-atelier-ink sm:px-6 sm:pt-5">Needs your attention</h2>
        {attention.length ? (
          <ul className="mt-2 divide-y divide-atelier-border/70 pb-1">
            {attention.map((a) => (
              <AttentionRow key={a.href} href={a.href} icon={a.icon} count={a.count}>
                {a.text}
              </AttentionRow>
            ))}
          </ul>
        ) : (
          <p className="px-4 pb-5 pt-2 text-sm text-atelier-muted sm:px-6">You&apos;re all caught up.</p>
        )}
      </Panel>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Owed in naira" value={money ? wholeMoney(money.NGN, "NGN") : "-"} />
        <Stat label="Owed in dollars" value={money ? wholeMoney(money.USD, "USD") : "-"} />
        {showDecember ? (
          <Stat label="December booked" value={dec ? (dec.capacity === null ? dec.booked : `${dec.booked} / ${dec.capacity}`) : "-"} />
        ) : null}
        <Stat label="Subscribers" value={subscribers ?? "-"} />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Panel title="Next calls" className="lg:col-span-3">
          {callsFailed ? (
            <p className="mb-2 text-sm text-atelier-muted">Couldn&apos;t load every call. Refresh to try again.</p>
          ) : null}
          {calls.length ? (
            <ul className="-mx-4 divide-y divide-atelier-border/70 sm:-mx-6">
              {calls.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:px-6">
                  <div className="w-24 shrink-0">
                    <p className="text-sm font-medium text-atelier-ink">{dayLabel(c.slotStart)}</p>
                    <p className="text-sm tabular-nums text-atelier-muted">{formatSlot(c.slotStart, LAGOS).time}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link href={c.href} className="block truncate font-medium text-atelier-ink hover:text-purple-dark">
                      {c.name}
                    </Link>
                    {c.detail}
                  </div>
                  <div className="-mr-2.5 flex items-center gap-1">
                    {c.meetUrl ? (
                      <a href={c.meetUrl} target="_blank" rel="noopener noreferrer" className={pillLink}>
                        Join
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                      </a>
                    ) : null}
                    {c.whatsapp ? (
                      <a href={whatsappLink(c.whatsapp)} target="_blank" rel="noopener noreferrer" className={pillLink}>
                        WhatsApp
                      </a>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : callsFailed ? null : (
            <EmptyState icon={CalendarCheck} title="No calls booked yet." />
          )}
        </Panel>

        <Panel
          title="Latest enquiries"
          className="lg:col-span-2"
          actions={
            <Link href="/admin/bookings" className={pillLink}>
              View all
            </Link>
          }
        >
          {!enquiries.length ? (
            <EmptyState icon={Sparkles} title="No enquiries yet." />
          ) : (
            <ul className="-mx-4 divide-y divide-atelier-border/70 sm:-mx-6">
              {enquiries.map((e) => {
                const status = enquiryStatus[e.status] ?? { label: e.status, tone: "neutral" as Tone };
                return (
                  <li key={e.id} className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-6">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-atelier-ink">{e.name}</p>
                      <p className="flex gap-1 text-sm text-atelier-muted">
                        <span className="truncate">{servicesLabel(e)}</span>
                        <span className="shrink-0">
                          · {new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: LAGOS }).format(e.createdAt)}
                        </span>
                      </p>
                    </div>
                    <Badge tone={status.tone}>{status.label}</Badge>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
