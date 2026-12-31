import { ChevronDown } from "lucide-react";
import type { Field } from "@/lib/agreement/document";

const inputMode = (key: string) => (key.endsWith("_email") ? "email" : key.endsWith("_whatsapp") ? "tel" : undefined);

const autofill: Record<string, string> = { client_name: "name", client_address: "street-address", client_whatsapp: "tel" };

/** A blank in the running text. It grows with what's typed, so the clause still reads as a sentence. */
export function Blank({
  field,
  value,
  max = 500,
  own = false,
  disabled,
  onChange,
  onEnter
}: {
  field: Field;
  value: string;
  max?: number;
  /** Whether it asks people about themselves, so their phone can offer to fill it in. */
  own?: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
  onEnter?: () => void;
}) {
  const { key, label, choices } = field;
  const box = `rounded-[3px] border-0 px-1.5 py-0 text-base leading-relaxed text-atelier-ink placeholder:text-atelier-ink/70 focus:ring-2 focus:ring-mat ${value ? "bg-thread/25" : "bg-thread/70"}`;

  if (key.endsWith("_date")) {
    return <input type="date" data-blank={key} aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={box} />;
  }
  if (choices.length) {
    // The menu lies unseen over its own answer, because a menu's text can't run on to a second line.
    return (
      <span className="relative inline-flex max-w-full rounded-[3px] focus-within:ring-2 focus-within:ring-mat">
        <span aria-hidden className={`flex min-w-0 items-center gap-1 ${box}`}>
          <span className={`min-w-0 ${value ? "" : "text-atelier-ink/70"}`}>{value || label}</span>
          <ChevronDown className="h-4 w-4 shrink-0" />
        </span>
        <select
          data-blank={key}
          aria-label={label}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        >
          <option value="" disabled>
            {label}
          </option>
          {choices.map((choice) => (
            <option key={choice} value={choice}>
              {choice}
            </option>
          ))}
        </select>
      </span>
    );
  }
  return (
    <span className="relative inline-grid min-w-12 max-w-full">
      <span aria-hidden className="invisible col-start-1 row-start-1 min-w-0 whitespace-pre-wrap break-words px-1.5 [overflow-wrap:anywhere]">
        {value || label}
      </span>
      <textarea
        data-blank={key}
        rows={1}
        cols={1}
        maxLength={max}
        inputMode={inputMode(key)}
        autoComplete={(own && autofill[key]) || "off"}
        spellCheck={false}
        aria-label={label}
        placeholder={label}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value.replace(/\s*\n\s*/g, " "))}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
          e.preventDefault();
          onEnter?.();
        }}
        className={`col-start-1 row-start-1 h-full w-full min-w-0 resize-none overflow-hidden [overflow-wrap:anywhere] ${box}`}
      />
    </span>
  );
}

/** Stands where someone else has still to fill something in. */
export const Waiting = ({ field }: { field: Field }) => <span className="text-atelier-muted">[{field.label}]</span>;
