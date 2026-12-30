"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { formatDay, formatTime, prefetchSlots } from "@/components/december/SlotPicker";
import { trackEvent } from "@/lib/analytics";
import { phoneText } from "@/lib/book/phone";
import {
  emptyBrief,
  PACKAGED_SERVICE,
  SERVICES,
  STYLES,
  type Birthday,
  type BookBrief,
  type BookErrorCode,
  type BookPayload,
  type BookResponse,
  type ServiceValue
} from "@/lib/book/types";
import { Booked } from "./Booked";
import { Coat } from "./Coat";
import { Shell } from "./Shell";
import type { Focus } from "./Stage";
import {
  AddressStep,
  BirthdayStep,
  ContactStep,
  DetailsStep,
  FitStep,
  HeardStep,
  NameStep,
  ReviewStep,
  ServiceStep,
  StyleStep,
  type EditTarget
} from "./steps";
import { BOOK_SLOTS, useTimeZone } from "./TimePicker";
import { TimeStep, type BookOutcome } from "./TimeStep";

const STEPS = ["name", "service", "style", "fit", "birthday", "address", "contact", "heard", "details", "review", "time", "done"] as const;
type Step = (typeof STEPS)[number];
const QUESTIONS = STEPS.length - 1;

const FOCUS: Record<Step, Focus> = {
  name: "label",
  service: "pocket",
  style: "whole",
  fit: "height",
  birthday: "buttons",
  address: "care",
  contact: "lining",
  heard: "label",
  details: "note",
  review: "whole",
  time: "tag",
  done: "rail"
};

const PAGE_TITLE = "Book a Consultation | GRWTEE";
const TITLES: Partial<Record<Step, string>> = {
  service: "Service",
  style: "Your style",
  fit: "Your fit",
  birthday: "Your birthday",
  address: "Your address",
  contact: "Your contact details",
  heard: "How you heard",
  details: "Extras",
  review: "Check your details",
  time: "Choose a time"
};

/** Kept for this tab only: the brief has a birthday and a home address in it. */
const STORAGE_KEY = "grwtee-book-v2";
/** Drafts from when there was one service, other styles and a full date of birth. */
const OLD_STORAGE_KEY = "grwtee-book-v1";

interface Draft {
  brief: BookBrief;
  step: Step;
  clientRef: string;
}

interface OldDraft extends Omit<Draft, "brief"> {
  brief: Omit<BookBrief, "services" | "stylingPackage" | "occupation" | "callVia" | "birthday" | "over18"> & {
    service: ServiceValue | "";
    birth: Birthday & { year: string };
  };
}

function readDraft(): string | null {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY) ?? window.sessionStorage.getItem(OLD_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeDraft(draft: Draft | null) {
  try {
    if (draft) window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    else window.sessionStorage.removeItem(STORAGE_KEY);
    window.sessionStorage.removeItem(OLD_STORAGE_KEY);
  } catch {
    // No storage (private mode): the flow still works, a reload just starts again.
  }
}

/** Keeps the answers that still stand, and goes back to the first step that needs a new one. */
function fromOldDraft({ brief: { service, birth, ...brief }, step, clientRef }: OldDraft): Draft {
  const styles = brief.styles.filter((word) => STYLES.some((s) => s.value === word));
  const redo: Step = service === PACKAGED_SERVICE ? "service" : styles.length < brief.styles.length ? "style" : "birthday";
  return {
    brief: { ...emptyBrief(), ...brief, services: service ? [service] : [], styles, birthday: { day: birth.day, month: birth.month } },
    step: STEPS.indexOf(redo) < STEPS.indexOf(step) ? redo : step,
    clientRef
  };
}

function parseDraft(raw: string | null): Draft | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as Draft | OldDraft;
    const { brief, step, clientRef } = "service" in saved.brief ? fromOldDraft(saved as OldDraft) : (saved as Draft);
    if (!STEPS.includes(step) || step === "done" || !brief.name.trim() || !clientRef) return null;
    // Drafts from before these were asked go back to the first one missing.
    const past = (asked: Step) => STEPS.indexOf(step) > STEPS.indexOf(asked);
    const noOccupation = brief.services.includes(PACKAGED_SERVICE) && !brief.occupation?.trim() && past("service");
    const unheard = !brief.heardFrom?.length && past("heard");
    return { brief: { ...emptyBrief(), ...brief }, step: noOccupation ? "service" : unheard ? "heard" : step, clientRef };
  } catch {
    return null;
  }
}

/** Adds the service picked on the Services page, and goes back to where it can be seen. */
function withService(draft: Draft, service: ServiceValue): Draft {
  if (draft.brief.services.includes(service)) return draft;
  const redo: Step = service === PACKAGED_SERVICE ? "service" : "review";
  return {
    ...draft,
    brief: { ...draft.brief, services: [...draft.brief.services, service] },
    step: STEPS.indexOf(redo) < STEPS.indexOf(draft.step) ? redo : draft.step
  };
}

/** Reads the draft once, so saving it later doesn't look like a new one to restore. */
function draftReader() {
  let raw: string | null | undefined;
  return () => (raw === undefined ? (raw = readDraft()) : raw);
}

const noSubscribe = () => () => {};

export interface BookFlowProps {
  initialCountry: string;
  /** Length of a consultation. */
  minutes: number;
}

export function BookFlow(props: BookFlowProps) {
  const [read] = useState(draftReader);
  const raw = useSyncExternalStore(noSubscribe, read, () => null);
  // Picked on the Services page. As a prop it would come back with the Back button after it's unticked.
  const picked = useSearchParams().get("service");
  const service = SERVICES.find((s) => s.value === picked)?.value;
  const draft = useMemo(() => {
    const saved = parseDraft(raw);
    return saved && service ? withService(saved, service) : saved;
  }, [raw, service]);
  return <Flow key={draft ? "draft" : "new"} draft={draft} service={service} {...props} />;
}

function Flow({ draft, initialCountry, minutes, service }: BookFlowProps & { draft: Draft | null; service?: ServiceValue }) {
  const [brief, setBrief] = useState<BookBrief>(
    () => draft?.brief ?? { ...emptyBrief(initialCountry), services: service ? [service] : [] }
  );
  const [step, setStep] = useState<Step>(draft?.step ?? "name");
  const [dir, setDir] = useState<1 | -1>(1);
  // One id per brief, so a retried request can't book twice.
  const [clientRef] = useState(() => draft?.clientRef ?? crypto.randomUUID());
  // The brief as it was when Edit was pressed on the review. Back returns to it.
  const [beforeEdit, setBeforeEdit] = useState<BookBrief | null>(null);
  const [sending, setSending] = useState(false);
  const [slot, setSlot] = useState<string | null>(null);
  const [booking, setBooking] = useState<Omit<BookResponse, "success"> | null>(null);
  const tz = useTimeZone();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  const index = STEPS.indexOf(step);
  const requested = booking !== null && !booking.slotStart;

  useEffect(() => {
    const title = step === "done" ? (requested ? "Request sent" : "You're booked") : TITLES[step];
    document.title = title ? `${title} | ${PAGE_TITLE}` : PAGE_TITLE;
  }, [step, requested]);

  useEffect(() => {
    if (step === "done" || !brief.name.trim()) return;
    writeDraft({ brief, step, clientRef });
    // The draft has the picked service now. Left in the address, a reload would add it again after it's unticked.
    const url = new URL(window.location.href);
    if (!url.searchParams.has("service")) return;
    url.searchParams.delete("service");
    window.history.replaceState(null, "", url);
  }, [brief, step, clientRef]);

  useEffect(() => {
    if (step === "review") prefetchSlots(BOOK_SLOTS);
  }, [step]);

  const update = (patch: Partial<BookBrief>) => setBrief((b) => ({ ...b, ...patch }));

  const go = (target: Step) => {
    setDir(STEPS.indexOf(target) >= index ? 1 : -1);
    setStep(target);
    trackEvent("book_step", { step: target });
    moved.current = true;
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const next = () => {
    setBeforeEdit(null);
    go(beforeEdit ? "review" : STEPS[index + 1]);
  };
  const back = () => {
    if (beforeEdit) setBrief(beforeEdit);
    setBeforeEdit(null);
    go(beforeEdit ? "review" : STEPS[index - 1]);
  };
  const edit = (target: EditTarget) => {
    setBeforeEdit(brief);
    go(target);
  };

  const book = async (slotStart: string | null, turnstileToken: string): Promise<BookOutcome> => {
    const payload: BookPayload = { ...brief, clientRef, slotStart, timezone: tz, turnstileToken };
    setSending(true);
    try {
      const res = await fetch("/api/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const json = (await res.json().catch(() => ({}))) as
        | BookResponse
        | { success?: false; error?: string; code?: BookErrorCode };
      if (!res.ok || !json.success) {
        const failed = json as { error?: string; code?: BookErrorCode };
        return { ok: false, code: failed.code, message: failed.error ?? "We couldn't send that. Try again." };
      }
      setBooking(json);
      setSlot(json.slotStart);
      writeDraft(null);
      trackEvent("book_done", { status: json.status });
      go("done");
      return { ok: true };
    } catch {
      return { ok: false, message: "We couldn't reach GRWTEE. Check your connection and try again." };
    } finally {
      setSending(false);
    }
  };

  const focusScreen = () => {
    if (!moved.current) return;
    const field = document.querySelector<HTMLElement>("[data-autofocus]");
    if (field && window.matchMedia("(pointer: fine)").matches) field.focus();
    else headingRef.current?.focus({ preventScroll: true });
  };

  const props = { brief, update, next, headingRef };
  const screens: Record<Step, () => ReactNode> = {
    name: () => <NameStep {...props} />,
    service: () => <ServiceStep {...props} />,
    style: () => <StyleStep {...props} />,
    fit: () => <FitStep {...props} />,
    birthday: () => <BirthdayStep {...props} />,
    address: () => <AddressStep {...props} />,
    contact: () => <ContactStep {...props} />,
    heard: () => <HeardStep {...props} />,
    details: () => <DetailsStep {...props} />,
    review: () => <ReviewStep {...props} onEdit={edit} />,
    time: () => (
      <TimeStep
        minutes={minutes}
        tz={tz}
        slot={slot}
        onSlot={setSlot}
        brief={brief}
        update={update}
        headingRef={headingRef}
        onBook={book}
      />
    ),
    done: () =>
      booking ? (
        <Booked
          name={brief.name}
          email={brief.email}
          phone={phoneText(brief.phone, brief.phoneCountry)}
          booking={booking}
          minutes={minutes}
          tz={tz}
          headingRef={headingRef}
        />
      ) : null
  };

  return (
    <Shell
      focus={step === "name" && !brief.name.trim() ? "pieces" : FOCUS[step]}
      coat={
        <Coat
          brief={brief}
          sewing={step === "name"}
          measuring={step === "fit"}
          tag={slot && index >= STEPS.indexOf("time") ? { day: formatDay(slot, tz), time: formatTime(slot, tz) } : null}
          onRail={step === "done"}
        />
      }
      screen={step}
      dir={dir}
      at={Math.min(index + 1, QUESTIONS) / QUESTIONS}
      onBack={(index > 0 || beforeEdit) && step !== "done" && !sending ? back : undefined}
      onShown={focusScreen}
    >
      {step === "done" ? null : <p className="sr-only">{`Step ${index + 1} of ${QUESTIONS}`}</p>}
      {screens[step]()}
    </Shell>
  );
}
