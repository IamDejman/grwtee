"use client";

import { useState } from "react";
import { Panel } from "@/components/admin/ui";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { CLIENT_SERVICES, LIMITS, SIZES, type Details } from "@/lib/clients/types";
import type { Draft } from "./useAutosave";

const often = [
  { value: "month", label: "Each month" },
  { value: "total", label: "In total" }
];

export function DetailsForm({
  draft,
  problems,
  onChange
}: {
  draft: Draft;
  problems: { name?: string; email?: string };
  onChange: (next: Draft) => void;
}) {
  const { name, email, details } = draft;
  // Fields whose problem may show: the ones they've left, before another tab was opened too.
  const [left, setLeft] = useState(() => ({ name: Boolean(problems.name), email: Boolean(problems.email) }));
  const set = (change: Partial<Details>) => onChange({ ...draft, details: { ...details, ...change } });

  return (
    <form className="grid items-start gap-4 lg:grid-cols-2 lg:gap-6" onSubmit={(e) => e.preventDefault()}>
      <div className="grid gap-4 lg:gap-6">
        <Panel title="Contact">
          <div className="space-y-4">
            <Input
              label="Name"
              required
              value={name}
              onChange={(e) => onChange({ ...draft, name: e.target.value })}
              onBlur={() => setLeft((l) => ({ ...l, name: true }))}
              error={left.name ? problems.name : undefined}
              maxLength={LIMITS.name}
              autoComplete="off"
              className="min-h-11"
            />
            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(e) => onChange({ ...draft, email: e.target.value })}
              onBlur={() => setLeft((l) => ({ ...l, email: true }))}
              error={left.email ? problems.email : undefined}
              maxLength={LIMITS.email}
              autoComplete="off"
              spellCheck={false}
              className="min-h-11"
            />
            <Input label="Phone" type="tel" value={details.phone} onChange={(e) => set({ phone: e.target.value })} maxLength={LIMITS.phone} autoComplete="off" className="min-h-11" />
            <Textarea label="Address" rows={5} value={details.address} onChange={(e) => set({ address: e.target.value })} maxLength={LIMITS.address} autoComplete="off" />
          </div>
        </Panel>
        <Panel title="Sizes">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {SIZES.map(({ key, label }) => (
              <Input
                key={key}
                label={label}
                value={details.sizes[key]}
                onChange={(e) => set({ sizes: { ...details.sizes, [key]: e.target.value } })}
                maxLength={LIMITS.size}
                autoComplete="off"
                className="min-h-11"
              />
            ))}
          </div>
        </Panel>
      </div>
      <div className="grid gap-4 lg:gap-6">
        <Panel title="Taste">
          <div className="space-y-4">
            <Textarea label="Likes" rows={3} value={details.likes} onChange={(e) => set({ likes: e.target.value })} maxLength={LIMITS.text} />
            <Textarea label="Dislikes" rows={3} value={details.dislikes} onChange={(e) => set({ dislikes: e.target.value })} maxLength={LIMITS.text} />
            <Textarea label="Favourite brands" rows={2} value={details.brands} onChange={(e) => set({ brands: e.target.value })} maxLength={LIMITS.text} />
          </div>
        </Panel>
        <Panel title="Agreed">
          <div className="space-y-4">
            <fieldset>
              <legend className="text-sm font-semibold text-gray-dark">Services</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {CLIENT_SERVICES.map(({ value, label }) => {
                  const on = details.services.includes(value);
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={on}
                      onClick={() => set({ services: on ? details.services.filter((s) => s !== value) : [...details.services, value] })}
                      className={`min-h-11 rounded-full px-4 text-left text-sm transition ${
                        on ? "bg-atelier-ink text-white" : "bg-white text-atelier-muted ring-1 ring-inset ring-atelier-border hover:text-atelier-ink"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <div className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2">
              <Input
                label="Number of looks"
                inputMode="numeric"
                value={details.looks ?? ""}
                onChange={(e) => set({ looks: Number(e.target.value.replace(/\D/g, "").slice(0, 3)) || null })}
                autoComplete="off"
                className="min-h-11"
              />
              <Select
                label="How often"
                options={often}
                value={details.monthly ? "month" : "total"}
                onChange={(e) => set({ monthly: e.target.value === "month" })}
                className="h-11 bg-white"
              />
            </div>
          </div>
        </Panel>
        <Panel title="Notes for the client">
          <Textarea aria-label="Notes for the client" rows={5} value={details.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={LIMITS.text} />
        </Panel>
      </div>
    </form>
  );
}
