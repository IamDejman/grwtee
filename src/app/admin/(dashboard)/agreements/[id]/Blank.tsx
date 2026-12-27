import type { Field } from "@/lib/agreement/document";

const inputMode = (key: string) => (key.endsWith("_email") ? "email" : key.endsWith("_whatsapp") ? "tel" : undefined);

/** A blank in the running text. It grows with what's typed, so the clause still reads as a sentence. */
export function Blank({ field, value, onChange, onEnter }: { field: Field; value: string; onChange: (value: string) => void; onEnter: () => void }) {
  const { key, label } = field;
  const box = `rounded-[3px] border-0 px-1.5 py-0 text-base leading-relaxed text-atelier-ink placeholder:text-atelier-ink/70 focus:ring-2 focus:ring-mat ${value ? "bg-thread/25" : "bg-thread/70"}`;

  if (key.endsWith("_date")) {
    return <input type="date" data-blank={key} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={box} />;
  }
  return (
    <span className="relative inline-grid max-w-full">
      <span aria-hidden className="invisible col-start-1 row-start-1 min-w-0 whitespace-pre-wrap break-words px-1.5 [overflow-wrap:anywhere]">
        {value || label}
      </span>
      <textarea
        data-blank={key}
        rows={1}
        maxLength={500}
        inputMode={inputMode(key)}
        autoComplete="off"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\s*\n\s*/g, " "))}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
          e.preventDefault();
          onEnter();
        }}
        className={`col-start-1 row-start-1 h-full w-full min-w-0 resize-none overflow-hidden [overflow-wrap:anywhere] ${box}`}
      />
    </span>
  );
}
