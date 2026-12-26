"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useRef, useSyncExternalStore, type ReactNode, type Ref } from "react";
import { EASE, FieldError, RevealText } from "@/components/december/primitives";

/** Inputs sit on a running stitch that pulls tight when focused. */
export const fieldClass =
  "min-h-11 w-full rounded-none border-0 border-b-2 border-dashed border-chalk/45 bg-transparent px-0 pb-2 pt-1 font-body text-xl text-cream transition-colors focus:border-solid focus:border-thread focus:ring-0 focus-visible:!outline-none aria-[invalid=true]:border-coral";

export type Errors = Record<string, string | undefined>;

const noSubscribe = () => () => {};

/** One question: heading, answer, and the button to go on. Enter submits. */
export function Question({
  title,
  headingRef,
  children,
  cta,
  loading = false,
  validate,
  onValid,
  aside
}: {
  title: string;
  headingRef: Ref<HTMLHeadingElement>;
  children: ReactNode;
  /** Left out when there is nothing to submit. */
  cta?: string;
  loading?: boolean;
  /** Returns the problems found, having shown them. */
  validate?: () => Errors;
  onValid: () => void;
  aside?: ReactNode;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  // Before React is running the browser would submit the form itself, putting the answers in the URL.
  const running = useSyncExternalStore(noSubscribe, () => true, () => false);
  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (loading) return;
        const errors = validate?.() ?? {};
        if (Object.values(errors).some(Boolean)) {
          requestAnimationFrame(() => {
            const bad = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"]');
            (bad?.matches("input, select, textarea") ? bad : bad?.querySelector<HTMLElement>("input"))?.focus();
          });
          return;
        }
        onValid();
      }}
    >
      <RevealText
        text={title}
        headingRef={headingRef}
        className="font-heading text-[2rem] font-medium leading-[1.12] text-cream sm:text-5xl lg:text-[3.4rem]"
      />
      <div className="reveal-fade-up mt-7 lg:mt-10" style={{ animationDelay: "0.15s" }}>
        {children}
      </div>
      <div className="reveal-fade-up mt-9 flex flex-wrap items-center gap-x-8 gap-y-4 lg:mt-12" style={{ animationDelay: "0.25s" }}>
        {cta ? (
          <LabelButton loading={loading} disabled={!running}>
            {cta}
          </LabelButton>
        ) : null}
        {aside}
      </div>
    </form>
  );
}

const labelClass =
  "sewn-label relative inline-flex min-h-14 items-center rounded-[3px] bg-[#FBF6E9] px-9 py-2 text-left font-accent text-lg font-semibold leading-tight text-mat-deep transition-transform duration-200 active:scale-[0.98]";

/** A woven label, sewn on at both ends. */
export function LabelButton({
  children,
  loading = false,
  disabled = false,
  type = "submit",
  onClick
}: {
  children: ReactNode;
  loading?: boolean;
  disabled?: boolean;
  type?: "submit" | "button";
  onClick?: () => void;
}) {
  return (
    <>
      <button
        type={type}
        onClick={loading ? undefined : onClick}
        disabled={disabled}
        aria-disabled={loading}
        className={`${labelClass} aria-disabled:cursor-progress aria-disabled:opacity-60`}
      >
        {children}
      </button>
      <span role="status" className="sr-only">
        {loading ? "Sending" : ""}
      </span>
    </>
  );
}

export function LabelLink({ children, ...anchor }: { children: ReactNode; href: string; target?: string; rel?: string }) {
  return (
    <a {...anchor} className={labelClass}>
      {children}
    </a>
  );
}

export const textLinkClass =
  "inline-flex min-h-11 items-center font-body text-base text-chalk underline decoration-chalk/50 decoration-dashed underline-offset-[6px] transition-colors hover:text-thread hover:decoration-thread disabled:opacity-50";

export function TextLink({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={textLinkClass}
    >
      {children}
    </button>
  );
}

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "className">;

export function Field({
  id,
  label,
  value,
  onChange,
  error,
  className = "",
  inputClassName = "",
  ...input
}: InputProps & {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  className?: string;
  /** For an input narrower than its error message. */
  inputClassName?: string;
}) {
  return (
    <div className={className}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <input
        id={id}
        name={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`${fieldClass} ${inputClassName}`}
        {...input}
      />
      <div id={`${id}-error`}>
        <FieldError message={error} />
      </div>
    </div>
  );
}

export function FieldLabel({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="block font-body text-[0.95rem] text-chalk">
      {children}
    </label>
  );
}

/** Running stitch drawn under a chosen answer. */
export function Stitch({ on }: { on: boolean }) {
  const still = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {on ? (
        <motion.span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 block border-b-2 border-dashed border-thread"
          initial={{ clipPath: "inset(0 100% 0 0)" }}
          animate={{ clipPath: "inset(0 0% 0 0)" }}
          exit={{ opacity: 0 }}
          transition={{ duration: still ? 0 : 0.45, ease: EASE }}
        />
      ) : null}
    </AnimatePresence>
  );
}
