"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { getCountries } from "libphonenumber-js";
import Link from "next/link";
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { EASE, FieldError } from "@/components/december/primitives";
import { Wordmark } from "@/components/ui/Wordmark";
import { birthdayText, parseBirthday } from "@/lib/book/birthday";
import {
  budgetText,
  CURRENCIES,
  HEARD_FROM,
  HEIGHT,
  LIMITS,
  MAX_STYLES,
  MONTHS,
  PACKAGED_SERVICE,
  PACKAGES,
  SERVICES,
  SIZE_SYSTEMS,
  STYLES,
  firstName,
  isDay,
  packageLabel,
  serviceLabel,
  type BookBrief,
  type HeardFrom,
  type ServiceValue,
  type StyleWord
} from "@/lib/book/types";
import { phoneText } from "@/lib/book/phone";
import { parseEmail } from "@/lib/security/email-validation";
import { FABRICS } from "./fabrics";
import { Gem } from "./Gem";
import { Choices, CrossStitch, Field, FieldLabel, Question, SewnButton, Stitch, TextLink, Tick, fieldClass, type Errors } from "./ui";
import { phoneError, WhatsAppField } from "./WhatsAppField";

export type EditTarget = "name" | "service" | "style" | "fit" | "birthday" | "address" | "contact" | "heard" | "details";

export interface StepProps {
  brief: BookBrief;
  update: (patch: Partial<BookBrief>) => void;
  next: () => void;
  headingRef: Ref<HTMLHeadingElement>;
}

/** Errors for a step. Changing an answer clears its error. */
function useErrors() {
  const [errors, setErrors] = useState<Errors>({});
  const check = (found: Errors) => {
    setErrors(found);
    return found;
  };
  const clear = (key: string) => setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
  return { errors, check, clear };
}

export function NameStep({ brief, update, next, headingRef }: StepProps) {
  const { errors, check, clear } = useErrors();
  // On a slow phone the name can be typed before React is running: keep it.
  const keepTyped = useRef(() => {
    const typed = document.querySelector<HTMLInputElement>("#name")?.value;
    if (typed && !brief.name) update({ name: typed });
  });
  useLayoutEffect(() => keepTyped.current(), []);
  return (
    <Question
      title="Ready to be Tee's Muse?"
      headingRef={headingRef}
      cta="Start"
      validate={() => check({ name: brief.name.trim().length > 1 ? undefined : "Enter your full name." })}
      onValid={next}
    >
      <Field
        id="name"
        label="Full name"
        value={brief.name}
        onChange={(name) => {
          update({ name });
          clear("name");
        }}
        error={errors.name}
        autoComplete="name"
        autoCapitalize="words"
        spellCheck={false}
        maxLength={LIMITS.name}
        required
        data-autofocus
      />
    </Question>
  );
}

export function ServiceStep({ brief, update, next, headingRef }: StepProps) {
  const { errors, check, clear } = useErrors();
  const still = useReducedMotion();
  const packaged = brief.services.includes(PACKAGED_SERVICE);
  const toggle = (value: ServiceValue) => {
    const on = brief.services.includes(value);
    update({
      services: on ? brief.services.filter((s) => s !== value) : [...brief.services, value],
      ...(value === PACKAGED_SERVICE ? { stylingPackage: "", occupation: "" } : {})
    });
    clear("services");
    if (value === PACKAGED_SERVICE) {
      clear("package");
      clear("occupation");
    }
  };
  return (
    <Question
      title={`What can we do for you, ${firstName(brief.name)}?`}
      headingRef={headingRef}
      cta="Next"
      validate={() =>
        check({
          services: brief.services.length ? undefined : "Choose at least one service.",
          package: packaged && !brief.stylingPackage ? "Choose a package." : undefined,
          occupation: packaged && !brief.occupation.trim() ? "Enter your occupation." : undefined
        })
      }
      onValid={next}
    >
      <fieldset
        data-invalid={Boolean(errors.services)}
        aria-describedby="services-error"
        className="grid gap-x-4 sm:grid-cols-2"
      >
        <legend className="sr-only">Services</legend>
        <div id="services-error" className="sm:col-span-2">
          <FieldError message={errors.services} />
        </div>
        {SERVICES.map(({ value, label }) => {
          const selected = brief.services.includes(value);
          return (
            <label
              key={value}
              className={`flex min-h-12 cursor-pointer items-center gap-3.5 py-2 font-body text-[1.05rem] leading-snug transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-thread ${
                selected ? "text-thread" : "text-cream hover:text-thread"
              }`}
            >
              <input
                type="checkbox"
                name="services"
                value={value}
                checked={selected}
                onChange={() => toggle(value)}
                className="sr-only"
              />
              <CrossStitch on={selected} />
              {label}
            </label>
          );
        })}
      </fieldset>
      <AnimatePresence initial={false}>
        {packaged ? (
          <motion.div
            key="packages"
            className="-mx-1 overflow-hidden px-1"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: still ? 0 : 0.4, ease: EASE }}
          >
            <fieldset
              role="radiogroup"
              aria-required="true"
              aria-invalid={Boolean(errors.package)}
              aria-describedby="package-error"
              className="pb-1 pt-7"
            >
              <legend className="float-left mb-1 w-full font-heading text-xl text-cream sm:text-2xl">Contract Styling, each month</legend>
              <div id="package-error" className="clear-left">
                <FieldError message={errors.package} />
              </div>
              <div className="grid gap-x-4 sm:grid-cols-2">
                {PACKAGES.map(({ value, label }) => {
                  const selected = brief.stylingPackage === value;
                  return (
                    <label
                      key={value}
                      className={`flex min-h-12 cursor-pointer items-center gap-3.5 py-2 font-body text-[1.05rem] leading-snug transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-thread ${
                        selected ? "text-thread" : "text-cream hover:text-thread"
                      }`}
                    >
                      <input
                        type="radio"
                        name="stylingPackage"
                        value={value}
                        checked={selected}
                        onChange={() => {
                          update({ stylingPackage: value });
                          clear("package");
                        }}
                        className="sr-only"
                      />
                      <SewnButton on={selected} />
                      {label}
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <div className="pb-1 pt-6">
              <Field
                id="occupation"
                label="Occupation"
                value={brief.occupation}
                onChange={(occupation) => {
                  update({ occupation });
                  clear("occupation");
                }}
                error={errors.occupation}
                autoComplete="organization-title"
                maxLength={LIMITS.occupation}
                required
              />
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </Question>
  );
}

/** A swatch cut with pinking shears. */
const SWATCH = (() => {
  const [w, h, tooth] = [120, 104, 8];
  const points: string[] = [];
  for (let x = 0; x < w; x += tooth) points.push(`${x + 4} 4`, `${x + tooth} ${x + tooth < w ? 0 : 4}`);
  for (let y = 0; y < h - tooth; y += tooth) points.push(`${w - 4} ${y + 8}`, `${w} ${y + 12}`);
  for (let x = w; x > 0; x -= tooth) points.push(`${x - 4} ${h - 4}`, `${x - tooth} ${x - tooth > 0 ? h : h - 4}`);
  for (let y = h - tooth; y > 4; y -= tooth) points.push(`4 ${y}`, `0 ${y - 4}`);
  return `M${points.join("L")}Z`;
})();

const PARTS = ["Coat", "Lapels", "Sleeves"];

export function StyleStep({ brief, update, next, headingRef }: StepProps) {
  const { errors, check, clear } = useErrors();
  const toggle = (value: StyleWord) => {
    const on = brief.styles.includes(value);
    if (!on && brief.styles.length >= MAX_STYLES) return;
    update({ styles: on ? brief.styles.filter((s) => s !== value) : [...brief.styles, value] });
    clear("styles");
  };
  return (
    <Question
      title="Pick up to three styles that feel like you"
      headingRef={headingRef}
      cta="Next"
      validate={() => check({ styles: brief.styles.length ? undefined : "Pick at least one style." })}
      onValid={next}
    >
      <fieldset
        data-invalid={Boolean(errors.styles)}
        aria-describedby="styles-error"
        className="grid grid-cols-4 gap-x-3 gap-y-5 sm:gap-x-5"
      >
        <legend className="sr-only">Styles</legend>
        {STYLES.map(({ value, fabric }, i) => {
          const order = brief.styles.indexOf(value);
          const selected = order >= 0;
          const full = !selected && brief.styles.length >= MAX_STYLES;
          return (
            <label
              key={value}
              className={`block rounded-sm text-center has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-thread ${
                full ? "cursor-not-allowed" : "cursor-pointer"
              }`}
            >
              <input
                type="checkbox"
                name="styles"
                value={value}
                checked={selected}
                aria-disabled={full}
                onChange={() => toggle(value)}
                className="sr-only"
              />
              <motion.svg
                viewBox="-4 -10 128 122"
                aria-hidden="true"
                className="block w-full overflow-visible"
                initial={{ opacity: 0, y: -26, rotate: i % 2 ? 7 : -7 }}
                animate={{ opacity: full ? 0.35 : 1, y: selected ? -5 : 0, rotate: selected ? (i % 2 ? 3 : -3) : 0 }}
                whileHover={full ? undefined : { y: -5 }}
                transition={{ type: "spring", stiffness: 210, damping: 17, delay: selected || full ? 0 : 0.03 * i }}
              >
                <path d={SWATCH} fill="#150624" opacity=".4" transform={selected ? "translate(3 8)" : "translate(1 3)"} />
                <path d={SWATCH} fill={`url(#${FABRICS[value].id})`} />
                <AnimatePresence initial={false}>
                  {selected ? (
                    <motion.g
                      key="pin"
                      initial={{ opacity: 0, y: -30 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -24 }}
                      transition={{ type: "spring", stiffness: 420, damping: 24 }}
                    >
                      <path d="M60 6 54 24" stroke="#D9DBE3" strokeWidth="2.6" strokeLinecap="round" />
                      <circle cx="61" cy="3" r="8" fill="#F5CE47" stroke="#2A1242" strokeOpacity=".4" />
                      <circle cx="58.500" cy=".5" r="2.4" fill="#FFFFFF" opacity=".8" />
                    </motion.g>
                  ) : null}
                </AnimatePresence>
              </motion.svg>
              <span className={`mt-1.5 block font-body text-[0.8rem] leading-tight sm:text-base ${selected ? "text-thread" : full ? "text-chalk/50" : "text-cream"}`}>
                {value}
              </span>
              <span className="block h-5 font-heading text-sm italic text-chalk">{selected ? PARTS[order] : <span className="sr-only">{fabric}</span>}</span>
            </label>
          );
        })}
      </fieldset>
      <div id="styles-error">
        <FieldError message={errors.styles} />
      </div>
    </Question>
  );
}

const feet = (cm: number) => {
  const inches = Math.round(cm / 2.54);
  return `${Math.floor(inches / 12)} ft ${inches % 12} in`;
};

export function FitStep({ brief, update, next, headingRef }: StepProps) {
  const { heightCm } = brief;
  const given = heightCm !== null || [brief.topSize, brief.bottomSize, brief.shoeSize].some((s) => s.trim());
  const setHeight = (e: { currentTarget: HTMLInputElement }) => update({ heightCm: Number(e.currentTarget.value) });
  return (
    <Question title="How do your clothes fit?" headingRef={headingRef} cta={given ? "Next" : "Skip"} onValid={next}>
      <div className="flex min-h-11 items-baseline gap-3 sm:gap-5">
        <FieldLabel htmlFor="height">Height</FieldLabel>
        <output htmlFor="height" className="ml-auto whitespace-nowrap font-heading text-xl lining-nums text-cream sm:text-2xl">
          {heightCm === null ? "-" : `${heightCm} cm, ${feet(heightCm)}`}
        </output>
        {heightCm === null ? null : (
          <TextLink
            onClick={() => {
              update({ heightCm: null });
              document.getElementById("height")?.focus();
            }}
          >
            Clear
          </TextLink>
        )}
      </div>
      <input
        id="height"
        type="range"
        min={HEIGHT.min}
        max={HEIGHT.max}
        value={heightCm ?? HEIGHT.start}
        aria-valuetext={heightCm === null ? "Not set" : `${heightCm} centimetres, ${feet(heightCm)}`}
        onChange={setHeight}
        // A tap on the thumb where it already stands is an answer too.
        onPointerUp={setHeight}
        className="button-range mt-1"
      />

      <fieldset className="mt-6 flex gap-6">
        <legend className="sr-only">Size system</legend>
        {SIZE_SYSTEMS.map((system) => (
          <label
            key={system}
            className={`relative flex min-h-11 min-w-11 cursor-pointer items-center justify-center px-1 font-accent text-base has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-thread ${
              brief.sizeSystem === system ? "text-thread" : "text-cream hover:text-thread"
            }`}
          >
            <input
              type="radio"
              name="sizeSystem"
              value={system}
              checked={brief.sizeSystem === system}
              onChange={() => update({ sizeSystem: system })}
              className="sr-only"
            />
            {system}
            <Stitch on={brief.sizeSystem === system} />
          </label>
        ))}
      </fieldset>
      <div className="mt-5 grid grid-cols-3 gap-6">
        <Field id="topSize" label="Top" value={brief.topSize} onChange={(topSize) => update({ topSize })} maxLength={LIMITS.size} autoComplete="off" />
        <Field id="bottomSize" label="Bottom" value={brief.bottomSize} onChange={(bottomSize) => update({ bottomSize })} maxLength={LIMITS.size} autoComplete="off" />
        <Field id="shoeSize" label="Shoes" value={brief.shoeSize} onChange={(shoeSize) => update({ shoeSize })} maxLength={LIMITS.size} autoComplete="off" />
      </div>
    </Question>
  );
}

export function BirthdayStep({ brief, update, next, headingRef }: StepProps) {
  const { errors, check, clear } = useErrors();
  const { birthday } = brief;
  const set = (key: keyof typeof birthday, value: string) => {
    update({ birthday: { ...birthday, [key]: value } });
    clear(key);
  };
  return (
    <Question
      title="When is your birthday?"
      headingRef={headingRef}
      cta="Next"
      validate={() => {
        const result = parseBirthday(birthday);
        return check({
          ...(result.ok ? {} : { [result.field]: result.message }),
          over18: brief.over18 ? undefined : "You need to be 18 or over. Ask a parent or guardian to book for you."
        });
      }}
      onValid={next}
    >
      <Field
        id="day"
        label="Day"
        inputClassName="max-w-24"
        value={birthday.day}
        onChange={(v) => set("day", v.replace(/\D/g, "").slice(0, 2))}
        error={errors.day}
        inputMode="numeric"
        autoComplete="bday-day"
        required
        data-autofocus
      />

      <fieldset data-invalid={Boolean(errors.month)} className="mt-6">
        <legend className="font-body text-[0.95rem] text-chalk">Month</legend>
        <div className="-mx-1 mt-2 grid max-w-md grid-cols-6 gap-y-3">
          {MONTHS.map(({ name, stone, colour }, i) => {
            const value = String(i + 1);
            const selected = birthday.month === value;
            return (
              <label
                key={name}
                className="flex cursor-pointer flex-col items-center rounded-md has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-thread"
              >
                <input
                  type="radio"
                  name="month"
                  value={value}
                  checked={selected}
                  onChange={() => set("month", value)}
                  className="sr-only"
                  aria-label={`${name}, ${stone}`}
                />
                <motion.svg
                  viewBox="-13 -13 26 26"
                  aria-hidden="true"
                  className="h-11 w-11"
                  initial={{ scale: 0, rotate: -120 }}
                  animate={{ scale: selected ? 1.18 : 0.88, rotate: selected ? 45 : 0 }}
                  whileHover={{ rotate: 45 }}
                  transition={{ type: "spring", stiffness: 260, damping: 18, delay: birthday.month ? 0 : 0.2 + i * 0.03 }}
                >
                  <Gem colour={colour} />
                </motion.svg>
                <span aria-hidden="true" className={`mt-1 font-body text-[0.8rem] ${selected ? "font-heading italic text-thread" : "text-cream"}`}>
                  {selected ? stone : name.slice(0, 3)}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <FieldError message={errors.month} />

      <Tick
        name="over18"
        className="mt-7"
        checked={brief.over18}
        onChange={(over18) => {
          update({ over18 });
          clear("over18");
        }}
        error={errors.over18}
      >
        I&apos;m 18 or over
      </Tick>
    </Question>
  );
}

function useCountryNames() {
  return useMemo(() => {
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    return getCountries()
      .map((code) => ({ code: code as string, name: names.of(code) ?? code }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, []);
}

export function AddressStep({ brief, update, next, headingRef }: StepProps) {
  const { errors, check, clear } = useErrors();
  const countries = useCountryNames();
  const set = (key: "addressLine" | "city" | "region" | "postcode" | "country") => (value: string) => {
    update({ [key]: value });
    clear(key);
  };
  return (
    <Question
      title="Where do you live?"
      headingRef={headingRef}
      cta="Next"
      validate={() =>
        check({
          addressLine: brief.addressLine.trim() ? undefined : "Enter your street address.",
          city: brief.city.trim() ? undefined : "Enter your city.",
          country: brief.country ? undefined : "Choose your country."
        })
      }
      onValid={next}
    >
      <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
        <Field
          id="addressLine"
          label="Street address"
          className="sm:col-span-2"
          value={brief.addressLine}
          onChange={set("addressLine")}
          error={errors.addressLine}
          autoComplete="street-address"
          maxLength={LIMITS.address}
          required
          data-autofocus
        />
        <Field id="city" label="City" value={brief.city} onChange={set("city")} error={errors.city} autoComplete="address-level2" maxLength={LIMITS.city} required />
        <Field id="region" label="State or region (optional)" value={brief.region} onChange={set("region")} autoComplete="address-level1" maxLength={LIMITS.region} />
        <Field id="postcode" label="Postcode (optional)" value={brief.postcode} onChange={set("postcode")} autoComplete="postal-code" maxLength={LIMITS.postcode} />
        <div>
          <FieldLabel htmlFor="country">Country</FieldLabel>
          <select
            id="country"
            name="country"
            value={brief.country}
            onChange={(e) => {
              set("country")(e.target.value);
              // The phone code follows until a number is typed.
              if (!brief.phone.trim()) update({ phoneCountry: e.target.value });
            }}
            autoComplete="country"
            aria-invalid={Boolean(errors.country)}
            aria-describedby="country-error"
            className={`${fieldClass} h-11 cursor-pointer [&>option]:bg-mat-deep [&>option]:text-cream`}
          >
            <option value="" disabled />
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
          <div id="country-error">
            <FieldError message={errors.country} />
          </div>
        </div>
      </div>
    </Question>
  );
}

function emailError(value: string) {
  if (!value) return "Enter your email address.";
  const result = parseEmail(value);
  return result.ok ? undefined : `${result.message}.`;
}

export function ContactStep({ brief, update, next, headingRef }: StepProps) {
  const { errors, check, clear } = useErrors();
  return (
    <Question
      title="How do we reach you?"
      headingRef={headingRef}
      cta="Next"
      validate={() => check({ email: emailError(brief.email.trim()), phone: phoneError(brief) })}
      onValid={next}
    >
      <Field
        id="email"
        label="Email"
        type="email"
        inputMode="email"
        value={brief.email}
        onChange={(email) => {
          update({ email });
          clear("email");
        }}
        error={errors.email}
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={254}
        required
        data-autofocus
      />
      <div className="mt-7">
        <WhatsAppField
          label="WhatsApp"
          brief={brief}
          onChange={(patch) => {
            update(patch);
            clear("phone");
          }}
          error={errors.phone}
        />
      </div>
    </Question>
  );
}

export function HeardStep({ brief, update, next, headingRef }: StepProps) {
  const { errors, check, clear } = useErrors();
  const toggle = (value: HeardFrom) => {
    const on = brief.heardFrom.includes(value);
    update({ heardFrom: on ? brief.heardFrom.filter((h) => h !== value) : [...brief.heardFrom, value] });
    clear("heardFrom");
  };
  return (
    <Question
      title="How did you hear about me?"
      headingRef={headingRef}
      cta="Next"
      validate={() => check({ heardFrom: brief.heardFrom.length ? undefined : "Choose at least one." })}
      onValid={next}
    >
      <fieldset data-invalid={Boolean(errors.heardFrom)} aria-describedby="heardFrom-error" className="grid gap-x-4 sm:grid-cols-2">
        <legend className="sr-only">How you heard about GRWTEE</legend>
        <div id="heardFrom-error" className="sm:col-span-2">
          <FieldError message={errors.heardFrom} />
        </div>
        {HEARD_FROM.map((value) => {
          const selected = brief.heardFrom.includes(value);
          return (
            <label
              key={value}
              className={`flex min-h-12 cursor-pointer items-center gap-3.5 py-2 font-body text-[1.05rem] leading-snug transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-thread ${
                selected ? "text-thread" : "text-cream hover:text-thread"
              }`}
            >
              <input type="checkbox" name="heardFrom" value={value} checked={selected} onChange={() => toggle(value)} className="sr-only" />
              <CrossStitch on={selected} />
              {value}
            </label>
          );
        })}
      </fieldset>
    </Question>
  );
}

/** "500,000", "500k", "1.5m" or a range of them. */
const AMOUNT = /^\d[\d,. ]*[km]?(\s*(-|to)\s*\d[\d,. ]*[km]?)?$/i;

const CURRENCY_CHOICES = CURRENCIES.map(({ value, label, symbol }) => ({ value, label: `${symbol} ${label}` }));

const SITES = [
  { value: "instagram", label: "Instagram" },
  { value: "pinterest", label: "Pinterest" }
] as const;
type Site = (typeof SITES)[number]["value"];

/** People leave out the "https://". */
const fullLink = (typed: string) => {
  const link = typed.trim();
  return !link || /^https?:\/\//i.test(link) ? link : `https://${link}`;
};

/** "@adaobi" */
const USERNAME = /^@([\w.-]{1,30})$/;

const today = () => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

export function DetailsStep({ brief, update, next, headingRef }: StepProps) {
  const { errors, check, clear } = useErrors();
  const [site, setSite] = useState<Site | "">("");
  const username = USERNAME.exec(brief.inspirationLink.trim())?.[1];
  const given = [brief.neededBy, brief.budget, brief.inspirationLink, brief.notes].some((v) => v.trim());
  return (
    <Question
      title="Anything else we should know?"
      headingRef={headingRef}
      cta={given ? "Next" : "Skip"}
      validate={() => {
        const link = fullLink(brief.inspirationLink);
        const linkOk = !link || Boolean(username) || (URL.canParse(link) && new URL(link).hostname.includes("."));
        const amount = brief.budget.trim();
        return check({
          neededBy: !brief.neededBy
            ? undefined
            : !isDay(brief.neededBy)
              ? "Check the year."
              : brief.neededBy < today()
                ? "Choose a date from today on."
                : undefined,
          currency: amount && !brief.budgetCurrency ? "Choose naira or dollars." : undefined,
          budget: amount && !AMOUNT.test(amount) ? "Enter the amount in numbers, like 500,000." : undefined,
          inspirationLink: linkOk ? undefined : "Enter a full link, or a username like @yourname.",
          site: username && !site ? "Choose Instagram or Pinterest." : undefined
        });
      }}
      onValid={() => {
        update({ inspirationLink: username ? `https://www.${site}.com/${username}` : fullLink(brief.inspirationLink) });
        next();
      }}
    >
      <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
        <Field
          id="neededBy"
          label="When do you need it?"
          type="date"
          min={today()}
          max="9999-12-31"
          value={brief.neededBy}
          onChange={(neededBy) => {
            update({ neededBy });
            clear("neededBy");
          }}
          error={errors.neededBy}
        />
        <div>
          <Field
            id="inspirationLink"
            label="Pinterest or Instagram"
            value={brief.inspirationLink}
            onChange={(inspirationLink) => {
              update({ inspirationLink });
              clear("inspirationLink");
              clear("site");
            }}
            error={errors.inspirationLink}
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={LIMITS.link}
          />
          {username ? (
            <div className="reveal-fade-up mt-2">
              <Choices
                label="Where that username is"
                name="site"
                options={SITES}
                value={site}
                onChange={(value) => {
                  setSite(value);
                  clear("site");
                }}
                invalid={Boolean(errors.site)}
                describedBy="site-error"
              />
              <div id="site-error">
                <FieldError message={errors.site} />
              </div>
            </div>
          ) : null}
        </div>
        <div className="sm:col-span-2">
          <FieldLabel htmlFor="budget">Budget</FieldLabel>
          <div className="flex flex-wrap items-end gap-x-8 gap-y-1">
            <Choices
              label="Budget in"
              name="budgetCurrency"
              options={CURRENCY_CHOICES}
              value={brief.budgetCurrency}
              onChange={(budgetCurrency) => {
                update({ budgetCurrency });
                clear("currency");
              }}
              invalid={Boolean(errors.currency)}
              describedBy="budget-error"
            />
            <input
              id="budget"
              name="budget"
              inputMode="decimal"
              value={brief.budget}
              onChange={(e) => {
                update({ budget: e.target.value });
                clear("budget");
                clear("currency");
              }}
              aria-invalid={Boolean(errors.budget)}
              aria-describedby="budget-error"
              maxLength={LIMITS.budget}
              autoComplete="off"
              className={`${fieldClass} min-w-[12rem] flex-1`}
            />
          </div>
          <div id="budget-error">
            <FieldError message={errors.currency ?? errors.budget} />
          </div>
        </div>
        <div className="sm:col-span-2">
          <FieldLabel htmlFor="notes">Notes</FieldLabel>
          <textarea
            id="notes"
            name="notes"
            rows={3}
            value={brief.notes}
            onChange={(e) => update({ notes: e.target.value })}
            maxLength={LIMITS.notes}
            className={`${fieldClass} resize-none leading-relaxed [field-sizing:content] max-h-60`}
          />
        </div>
      </div>
    </Question>
  );
}

const longDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));

export function ReviewStep({ brief, update, next, headingRef, onEdit }: StepProps & { onEdit: (step: EditTarget) => void }) {
  const { errors, check, clear } = useErrors();
  const birthday = parseBirthday(brief.birthday);
  const country = brief.country ? (new Intl.DisplayNames(["en"], { type: "region" }).of(brief.country) ?? brief.country) : "";
  const sizes = [
    brief.topSize.trim() && `top ${brief.topSize.trim()}`,
    brief.bottomSize.trim() && `bottom ${brief.bottomSize.trim()}`,
    brief.shoeSize.trim() && `shoes ${brief.shoeSize.trim()}`
  ].filter(Boolean);
  const phone = phoneText(brief.phone, brief.phoneCountry);
  const rows: [string, EditTarget, ReactNode][] = [
    ["Name", "name", brief.name.trim()],
    [
      brief.services.length > 1 ? "Services" : "Service",
      "service",
      <ul key="services" className="space-y-2">
        {brief.services.map((s) => (
          <li key={s}>
            {serviceLabel(s)}
            {s === PACKAGED_SERVICE && brief.stylingPackage ? <span className="block text-chalk">{packageLabel(brief.stylingPackage)}</span> : null}
          </li>
        ))}
      </ul>
    ],
    ...(brief.occupation.trim() ? [["Occupation", "service", brief.occupation.trim()] as [string, EditTarget, ReactNode]] : []),
    ["Style", "style", brief.styles.join(", ")],
    ["Fit", "fit", [brief.heightCm !== null && `${brief.heightCm} cm`, sizes.length > 0 && `${brief.sizeSystem} ${sizes.join(", ")}`].filter(Boolean).join(", ")],
    ["Birthday", "birthday", birthday.ok ? birthdayText(birthday.value) : ""],
    ["Address", "address", [brief.addressLine, brief.city, brief.region, brief.postcode, country].map((v) => v.trim()).filter(Boolean).join(", ")],
    ["Contact", "contact", [brief.email.trim(), phone].filter(Boolean).join(", ")],
    ["Heard from", "heard", brief.heardFrom.join(", ")],
    ["Extras", "details", [isDay(brief.neededBy) && longDate(brief.neededBy), budgetText(brief), brief.inspirationLink.trim(), brief.notes.trim()].filter(Boolean).join(", ")]
  ];
  return (
    <Question
      title="Does this all look right?"
      headingRef={headingRef}
      cta="Choose a time"
      validate={() => check({ consent: brief.consent ? undefined : "Tick the box to go on." })}
      onValid={next}
    >
      <dl>
        {rows.map(([label, target, value], i) => (
          <motion.div
            key={label}
            className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 border-b border-dashed border-chalk/30 py-2.5 sm:grid-cols-[6.5rem_1fr_auto]"
            initial={{ opacity: 0, x: -18 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.45, delay: 0.12 + i * 0.05, ease: EASE }}
          >
            <dt className="font-body text-[0.95rem] text-chalk">{label}</dt>
            <dd className={`min-w-0 break-words font-body text-base text-cream max-sm:col-span-2 max-sm:row-start-2 ${target === "details" ? "line-clamp-2" : ""}`}>{value || "-"}</dd>
            <dd className="max-sm:col-start-2 max-sm:row-start-1">
              <button
                type="button"
                onClick={() => onEdit(target)}
                aria-label={`Edit ${label.toLowerCase()}`}
                className="-my-2 min-h-11 min-w-11 px-1 font-body text-[0.95rem] text-thread underline decoration-dashed underline-offset-4 hover:text-cream"
              >
                Edit
              </button>
            </dd>
          </motion.div>
        ))}
      </dl>
      <Tick
        name="consent"
        className="mt-6"
        checked={brief.consent}
        onChange={(consent) => {
          update({ consent });
          clear("consent");
        }}
        error={errors.consent}
      >
        I agree to the{" "}
        <Link href="/terms" target="_blank" className="text-thread underline underline-offset-4">
          terms
        </Link>{" "}
        and to <Wordmark /> keeping these details to style me.
      </Tick>
    </Question>
  );
}
