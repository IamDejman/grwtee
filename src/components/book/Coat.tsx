"use client";

import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { memo, useLayoutEffect, useRef, type ReactNode, type SVGProps } from "react";
import { HEIGHT, MONTHS, budgetText, isDay, serviceLabel, type BookBrief, type StyleWord } from "@/lib/book/types";
import { EASE } from "@/components/december/primitives";
import { FABRICS, type Fabric } from "./fabrics";
import { Gem } from "./Gem";

const PAPER = "#E9E1F2";
const INK = "#2A1242";
const SERIF = "'Playfair Display Variable', 'Playfair Display', serif";

// Left half of the coat. The right half is the same drawing mirrored about x = 300.
const front = (hem: number) =>
  `M240 112 L158 150 C178 196 186 244 184 296 C188 350 200 392 200 430 C196 540 172 ${hem - 120} 152 ${hem} Q226 ${hem + 14} 300 ${hem + 14} L300 354 Z`;
const SLEEVE = "M158 150 C132 162 118 196 112 240 L82 506 Q110 520 138 516 L184 300 C186 244 178 196 158 150 Z";
const COLLAR = "M240 112 C222 120 206 138 200 162 L194 202 L265 214 Z";
const LAPEL = "M265 214 L226 208 L178 224 C198 276 254 322 300 354 Z";
const POCKET = "M206 536 L274 542 L275 618 Q275 630 263 629 L212 624 Q201 623 202 612 Z";
const LINING = "M240 112 Q300 138 360 112 L300 354 Z";
const BACK_COLLAR = "M240 112 Q300 86 360 112 Q300 138 240 112 Z";
const BUTTONS = [376, 436, 496, 556];

/** The hem lets down as the client gets taller. */
const hemFor = (cm: number | null) => 716 + (((cm ?? HEIGHT.start) - HEIGHT.min) / (HEIGHT.max - HEIGHT.min)) * 120;

type Side = "left" | "right";

function Mirror({ children }: { children: (side: Side) => ReactNode }) {
  return (
    <>
      {children("left")}
      <g transform="translate(600 0) scale(-1 1)">{children("right")}</g>
    </>
  );
}

/** Cloth rolling out over a pattern piece, and rolling back up when the style is taken off. */
const Cloth = memo(function Cloth({
  clip,
  fabric,
  y,
  height,
  delay = 0,
  duration = 1
}: {
  clip: string;
  fabric: Fabric | null;
  y: number;
  height: number;
  delay?: number;
  duration?: number;
}) {
  const still = useReducedMotion();
  const time = still ? { duration: 0 } : { duration, delay, ease: EASE };
  return (
    <g clipPath={`url(#${clip})`}>
      <AnimatePresence initial={false} custom={fabric !== null}>
        {fabric ? (
          <motion.rect
            key={fabric.id}
            x="60"
            y={y}
            width="260"
            fill={`url(#${fabric.id})`}
            variants={{
              rolled: { height: 0, opacity: 1 },
              out: { height, opacity: 1, transition: time },
              // Under a new cloth, stay put until it has covered this one.
              gone: (covered: boolean) => (covered ? { opacity: 0.99, transition: time } : { height: 0, transition: time })
            }}
            initial="rolled"
            animate="out"
            exit="gone"
          />
        ) : null}
      </AnimatePresence>
    </g>
  );
});

/** A pattern piece: laid out on the mat until the client starts, then basted into place. */
function Piece({ d, together, away, children }: { d: string; together: boolean; away: [number, number, number]; children?: ReactNode }) {
  const still = useReducedMotion();
  const [x, y, rotate] = away;
  return (
    <motion.g
      initial={false}
      animate={together ? { x: 0, y: 0, rotate: 0 } : { x, y, rotate }}
      transition={still ? { duration: 0 } : { type: "spring", stiffness: 46, damping: 12, mass: 1.1 }}
    >
      <motion.path
        d={d}
        initial={false}
        animate={{ d }}
        transition={{ duration: still ? 0 : 0.35, ease: EASE }}
        fill="#4B2A6E"
        stroke={PAPER}
        strokeWidth="1.6"
        strokeDasharray="7 5"
        strokeLinejoin="round"
      />
      {children}
    </motion.g>
  );
}

/** Tailor's marks chalked on a piece before there is any cloth. */
function Marks({ show, x, y, rotate = 0, text, length = 90 }: { show: boolean; x: number; y: number; rotate?: number; text: string; length?: number }) {
  return (
    <motion.g initial={false} animate={{ opacity: show ? 0.8 : 0 }} transition={{ duration: 0.4 }}>
      <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
        <path d={`M0 0v${length}M-4 7 0 0l4 7M-4 ${length - 7} 0 ${length}l4-7`} fill="none" stroke={PAPER} strokeWidth="1.1" />
        <text x="9" y={length / 2} fill={PAPER} fontFamily={SERIF} fontStyle="italic" fontSize="13" transform={`rotate(90 9 ${length / 2})`} textAnchor="middle">
          {text}
        </text>
      </g>
    </motion.g>
  );
}

/** Sets text at `size`, or smaller when it would run past `width`. Returns how wide it came out. */
function shrink(el: SVGTextElement, size: number, width: number): number {
  el.style.fontSize = `${size}px`;
  const natural = el.getComputedTextLength();
  if (natural <= width) return natural;
  el.style.fontSize = `${(size * width) / natural}px`;
  return width;
}

function FitText({ size, width, children, ...text }: Omit<SVGProps<SVGTextElement>, "ref" | "children" | "width"> & { size: number; width: number; children: string }) {
  const ref = useRef<SVGTextElement>(null);
  useLayoutEffect(() => {
    if (ref.current) shrink(ref.current, size, width);
  }, [size, width, children]);
  return (
    <text ref={ref} textAnchor="middle" fontFamily={SERIF} fontSize={size} {...text}>
      {children}
    </text>
  );
}

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

function graphemes(text: string): string[] {
  if (typeof Intl.Segmenter !== "function") return Array.from(text);
  return Array.from(new Intl.Segmenter("en", { granularity: "grapheme" }).segment(text), (s) => s.segment);
}

/** The client's name, embroidered letter by letter with the needle waiting at the end of the thread. */
function StitchedName({ name, sewing }: { name: string; sewing: boolean }) {
  const text = name.length > 22 ? (name.split(/\s+/)[0] ?? "").slice(0, 22) : name;
  const letters = graphemes(text);
  const still = useReducedMotion();
  const ref = useRef<SVGTextElement>(null);
  const end = useMotionValue(0);
  const needle = useSpring(end, { stiffness: 260, damping: 22 });
  useLayoutEffect(() => {
    if (!ref.current) return;
    const tip = shrink(ref.current, 16, 76) / 2;
    end.set(tip);
    if (still) needle.jump(tip);
  }, [end, needle, still, text]);

  return (
    <g transform="translate(300 174)">
      <text
        ref={ref}
        textAnchor="middle"
        fontFamily={SERIF}
        fontStyle="italic"
        fontWeight="600"
        fontSize="16"
        fill="#5B2A86"
        style={{ whiteSpace: "pre" }}
      >
        {letters.map((letter, i) => (
          <tspan key={`${i}-${letter}`} className="stitch-in">
            {letter}
          </tspan>
        ))}
      </text>
      <motion.g style={{ x: needle }} initial={false} animate={{ opacity: sewing ? 1 : 0 }}>
        <path d="M1 0C8 4 10-10 17-13" fill="none" stroke="#5B2A86" strokeWidth=".7" />
        <path d="M2.4.6 25-20.6l1.6-.2-.4 1.5L3.4 1.4Z" fill="#E6E8EE" stroke="#8B8F9C" strokeWidth=".3" />
      </motion.g>
    </g>
  );
}

function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines[lines.length - 1];
    if (last !== undefined && `${last} ${word}`.length <= max) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

const springy = { type: "spring", stiffness: 190, damping: 15 } as const;

/** How the service tickets fan out of the pocket, front one first. */
const TICKETS = [
  { x: 0, y: 0, rotate: -4 },
  { x: 9, y: -9, rotate: 8 },
  { x: -9, y: -12, rotate: -15 }
];

const PLAIN = { stone: "Plain", colour: "#5B2A86" };

export interface CoatTag {
  day: string;
  time: string;
}

export function Coat({
  brief,
  sewing,
  measuring,
  tag,
  onRail,
  plainButtons
}: {
  brief: BookBrief;
  /** The name is being typed. */
  sewing: boolean;
  /** Height and sizes are being taken. */
  measuring: boolean;
  tag: CoatTag | null;
  onRail: boolean;
  /** A finished coat whose birthstone isn't known here. */
  plainButtons?: boolean;
}) {
  const still = useReducedMotion() ?? false;
  const name = brief.name.trimStart();
  const together = name.length > 0;
  const cloth = (word: StyleWord | undefined) => (word ? FABRICS[word] : null);
  const body = cloth(brief.styles[0]);
  const trim = cloth(brief.styles[1]) ?? body;
  const sleeves = cloth(brief.styles[2]) ?? body;
  const hem = hemFor(brief.heightCm);
  const month = brief.birthday.month ? MONTHS[Number(brief.birthday.month) - 1] : plainButtons ? PLAIN : null;
  // The last one picked is at the front.
  const tickets = brief.services.slice(-TICKETS.length);
  const city = brief.city.trim();
  const contact = brief.phone.trim() || brief.email.trim();
  const needed = isDay(brief.neededBy)
    ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${brief.neededBy}T00:00:00Z`))
    : "";
  const noted = Boolean(needed || brief.budget.trim() || brief.notes.trim() || brief.inspirationLink.trim());
  const heightY = (cm: number) => 880 - cm * 3.8;

  return (
    <g>
      <defs>
        <clipPath id="cut-front">
          <motion.path initial={false} animate={{ d: front(hem) }} transition={{ duration: still ? 0 : 0.35, ease: EASE }} d={front(hem)} />
        </clipPath>
        <clipPath id="cut-sleeve">
          <path d={SLEEVE} />
        </clipPath>
        <clipPath id="cut-lapel">
          <path d={LAPEL} />
        </clipPath>
        <clipPath id="cut-collar">
          <path d={COLLAR} />
        </clipPath>
        <clipPath id="cut-pocket">
          <path d={POCKET} />
        </clipPath>
        <linearGradient id="fall" x1="0" x2="1">
          <stop offset="0" stopColor="#000" stopOpacity=".38" />
          <stop offset=".35" stopColor="#000" stopOpacity="0" />
          <stop offset=".62" stopColor="#000" stopOpacity=".14" />
          <stop offset=".8" stopColor="#fff" stopOpacity=".07" />
          <stop offset="1" stopColor="#000" stopOpacity=".12" />
        </linearGradient>
        <linearGradient id="metal" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#F4F4F7" />
          <stop offset=".5" stopColor="#A9ABB8" />
          <stop offset="1" stopColor="#6F7180" />
        </linearGradient>
      </defs>

      {/* Rail and hanger */}
      <motion.rect x="-3000" y="4" width="6600" height="9" fill="url(#metal)" initial={false} animate={{ opacity: onRail ? 1 : 0 }} transition={{ duration: 0.8 }} />
      <motion.g initial={false} animate={{ y: together ? 0 : -170, opacity: together ? 1 : 0 }} transition={still ? { duration: 0 } : { ...springy, damping: 18 }}>
        <path d="M300 96V62C300 46 322 44 322 26A20 20 0 0 0 283 19" fill="none" stroke="url(#metal)" strokeWidth="5" strokeLinecap="round" />
        <path d="M300 88 162 150Q156 158 168 158L300 106 432 158Q444 158 438 150Z" fill="#A86B34" stroke="#5E3614" strokeWidth="1.4" strokeLinejoin="round" />
      </motion.g>

      {/* Inside the coat: lining, neck label, name tape */}
      <motion.g initial={false} animate={{ opacity: together ? 1 : 0 }} transition={{ duration: 0.5, delay: together ? 0.25 : 0 }}>
        <path d={LINING} fill={body ? "#6B2C6E" : "#4A2170"} />
        <path d="M262 118 300 354M338 118 300 354M300 128V354" stroke="#FFFFFF" strokeOpacity=".09" strokeWidth="2" />
        <path d="M250 112 300 92 350 112 300 106Z" fill="#A86B34" />
        <g>
          <rect x="257" y="142" width="86" height="42" rx="1.5" fill="#FBF6E9" />
          <rect x="259.5" y="144.5" width="81" height="37" fill="none" stroke="#5B2A86" strokeOpacity=".55" strokeWidth=".7" strokeDasharray="2.4 1.8" />
          <text x="300" y="155" textAnchor="middle" fontFamily={SERIF} fontSize="7.4" fontWeight="600" fill={INK}>
            GRWTEE
          </text>
          <StitchedName name={name} sewing={sewing} />
        </g>
        <AnimatePresence initial={false}>
          {contact ? (
            <motion.g key="name-tape" initial={{ opacity: 0, x: -26 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 26 }} transition={springy}>
              <rect x="267" y="192" width="66" height="19" fill="#FFFFFF" />
              <path d="M269 193.6v15.8M331 193.6v15.8" stroke="#C8143C" strokeWidth=".7" strokeDasharray="1.8 1.4" />
              <text x="300" y="199.6" textAnchor="middle" fontFamily={SERIF} fontStyle="italic" fontSize="5.2" fill="#C8143C">
                {brief.phone.trim() ? "If lost, call" : "If lost, email"}
              </text>
              <FitText x="300" y="207.4" size={7} width={58} fontWeight="600" fill="#C8143C">
                {cut(contact, 30)}
              </FitText>
            </motion.g>
          ) : null}
        </AnimatePresence>
      </motion.g>

      <Mirror>
        {(side) => (
          <Piece d={SLEEVE} together={together} away={[-74, 34, 9]}>
            <Cloth clip="cut-sleeve" fabric={sleeves} y={140} height={390} delay={0.12} />
            <motion.g initial={false} animate={{ opacity: sleeves ? 1 : 0 }} transition={{ duration: 0.5, delay: sleeves ? 0.7 : 0 }}>
              <path d={SLEEVE} fill="url(#fall)" />
              <path d={SLEEVE} fill="none" stroke="#000" strokeOpacity=".45" strokeWidth="1.2" />
              <path d="M88 462 Q116 474 146 470" fill="none" stroke={sleeves?.stitch} strokeWidth="1.2" strokeDasharray="4 3" />
            </motion.g>
            {side === "left" ? <Marks show={!sleeves} x={134} y={270} rotate={5} text="Sleeve, cut 2" length={130} /> : null}
          </Piece>
        )}
      </Mirror>

      {/* Care label, sewn into the side seam */}
      <AnimatePresence initial={false}>
        {city ? (
          <motion.g key="care" initial={{ x: 74, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 74, opacity: 0 }} transition={springy}>
            <rect x="96" y="668" width="92" height="40" fill="#FBF6E9" />
            <path d="M99 671v34" stroke="#5B2A86" strokeWidth=".8" strokeDasharray="2.4 1.8" />
            <FitText x="136" y="686" size={13} width={66} fontWeight="600" fill={INK}>
              {cut(city, 26)}
            </FitText>
            <g transform="translate(136 697)" fill="none" stroke={INK} strokeWidth=".8" strokeLinejoin="round">
              <path d="M-21-3.6-19 3.6h10l2-7.2M-21.4-1.4q1.8 1.6 3.7 0t3.7 0 3.7 0 3.7 0" />
              <path d="M-4 3.6 0-3.8 4 3.6ZM9 3.6h11V1a3 3 0 0 0-3-3h-6ZM11-3.8h7" />
            </g>
          </motion.g>
        ) : null}
      </AnimatePresence>

      <Mirror>
        {(side) => (
          <Piece d={front(hem)} together={together} away={[-34, 46, -3]}>
            <Cloth clip="cut-front" fabric={body} y={100} height={770} duration={1.25} />
            <motion.g initial={false} animate={{ opacity: body ? 1 : 0 }} transition={{ duration: 0.5, delay: body ? 0.8 : 0 }}>
              <rect x="150" y="100" width="150" height="770" fill="url(#fall)" clipPath="url(#cut-front)" />
              <path d={front(hem)} fill="none" stroke="#000" strokeOpacity=".45" strokeWidth="1.2" />
            </motion.g>
            {side === "left" ? <Marks show={!body} x={238} y={352} text="Front, cut 2" length={110} /> : null}
          </Piece>
        )}
      </Mirror>

      {/* The front edge laps over */}
      <motion.g initial={false} animate={{ opacity: together ? 1 : 0 }} transition={{ duration: 0.4, delay: together ? 0.5 : 0 }}>
        <motion.path
          initial={false}
          animate={{ d: `M284 344V${hem + 13}` }}
          transition={{ duration: still ? 0 : 0.35, ease: EASE }}
          d={`M284 344V${hem + 13}`}
          stroke={body ? "#000" : PAPER}
          strokeOpacity={body ? 0.5 : 0.7}
          strokeWidth="1.4"
          strokeDasharray={body ? undefined : "7 5"}
        />
      </motion.g>

      {/* Service tickets: each rises out of the pocket */}
      <AnimatePresence>
        {tickets.map((service, i) => (
          <motion.g
            key={service}
            initial={still ? { ...TICKETS[tickets.length - 1 - i], opacity: 0 } : { y: 82, rotate: 3, opacity: 1 }}
            animate={{ ...TICKETS[tickets.length - 1 - i], opacity: 1 }}
            exit={still ? { opacity: 0 } : { y: 82, rotate: 0, transition: { duration: 0.25, ease: "easeIn" } }}
            transition={still ? { duration: 0 } : springy}
          >
            <path d="M213 478h22a5 5 0 0 0 10 0h22v82h-54Z" fill={PAPER} stroke={INK} strokeOpacity=".35" strokeWidth=".8" />
            {wrap(serviceLabel(service).replace(/ \(.*\)$/, ""), 9).map((line, n) => (
              <text key={line} x="240" y={499 + n * 11.5} textAnchor="middle" fontFamily={SERIF} fontWeight="600" fontSize="9.6" fill={INK}>
                {line}
              </text>
            ))}
          </motion.g>
        ))}
      </AnimatePresence>

      <Mirror>
        {() => (
          <Piece d={POCKET} together={together} away={[-190, 210, -12]}>
            <Cloth clip="cut-pocket" fabric={trim} y={530} height={104} delay={0.35} duration={0.7} />
            <motion.g initial={false} animate={{ opacity: trim ? 1 : 0 }} transition={{ duration: 0.4, delay: trim ? 0.8 : 0 }}>
              <path d={POCKET} fill="none" stroke="#000" strokeOpacity=".5" strokeWidth="1.2" />
              <path d="M207 552 273 557" stroke="#000" strokeOpacity=".4" strokeWidth="1" />
              <path d="M210 541 206 612Q206 619 213 620L263 624.500Q271 625 270.500 617L270 546" fill="none" stroke={trim?.stitch} strokeWidth="1.1" strokeDasharray="4 3" />
            </motion.g>
          </Piece>
        )}
      </Mirror>

      <Mirror>
        {(side) => (
          <>
            <Piece d={LAPEL} together={together} away={[-150, -56, -22]}>
              <Cloth clip="cut-lapel" fabric={trim} y={200} height={160} delay={0.2} duration={0.8} />
              <motion.g initial={false} animate={{ opacity: trim ? 1 : 0 }} transition={{ duration: 0.4, delay: trim ? 0.8 : 0 }}>
                <path d={LAPEL} fill="#FFFFFF" fillOpacity=".07" stroke="#000" strokeOpacity=".5" strokeWidth="1.2" />
                <path d="M224 214 186 227C206 274 252 314 288 340" fill="none" stroke={trim?.stitch} strokeWidth="1.1" strokeDasharray="4 3" />
              </motion.g>
              {side === "left" ? <Marks show={!trim} x={222} y={222} rotate={-34} text="Lapel" length={66} /> : null}
            </Piece>
            <Piece d={COLLAR} together={together} away={[-86, -84, -30]}>
              <Cloth clip="cut-collar" fabric={trim} y={104} height={114} delay={0.1} duration={0.7} />
              <motion.path d={COLLAR} fill="none" stroke="#000" strokeWidth="1.2" initial={false} animate={{ strokeOpacity: trim ? 0.5 : 0 }} transition={{ duration: 0.4 }} />
            </Piece>
          </>
        )}
      </Mirror>
      <motion.path
        d={BACK_COLLAR}
        initial={false}
        animate={{ opacity: together ? 1 : 0 }}
        transition={{ duration: 0.4, delay: together ? 0.4 : 0 }}
        fill={trim ? `url(#${trim.id})` : "#4B2A6E"}
        stroke={trim ? "#00000080" : PAPER}
        strokeWidth="1.4"
        strokeDasharray={trim ? undefined : "7 5"}
      />

      {/* Buttons: chalk crosses until the birthstone is known */}
      {BUTTONS.map((y, i) => (
        <g key={y} transform={`translate(300 ${y})`}>
          <AnimatePresence initial={false}>
            {month ? (
              <motion.g
                key={month.stone}
                initial={still ? { opacity: 0 } : { scale: 0, rotate: -160 }}
                animate={still ? { opacity: 1 } : { scale: 1, rotate: 0 }}
                exit={{ opacity: 0, transition: { duration: 0.15 } }}
                transition={{ ...springy, delay: still ? 0 : i * 0.09 }}
              >
                <Gem colour={month.colour} />
              </motion.g>
            ) : (
              <motion.path
                key="mark"
                d="M-6-6 6 6M6-6-6 6"
                stroke={PAPER}
                strokeWidth="2"
                strokeLinecap="round"
                initial={{ opacity: 0 }}
                animate={{ opacity: together ? 1 : 0 }}
                exit={{ opacity: 0 }}
              />
            )}
          </AnimatePresence>
        </g>
      ))}

      {/* A note pinned on the skirt */}
      <AnimatePresence initial={false}>
        {noted ? (
          <motion.g
            key="note"
            initial={still ? { opacity: 0 } : { opacity: 0, y: -40, rotate: 14 }}
            animate={{ opacity: 1, y: 0, rotate: 3 }}
            exit={{ opacity: 0, y: 30, rotate: -8 }}
            transition={springy}
          >
            <path d="M328 650h84v74l-12 12h-72Z" fill="#FFF6C9" />
            <path d="M412 724h-12v12Z" fill="#D9C878" />
            {needed ? (
              <FitText x="370" y="680" size={13} width={74} fontStyle="italic" fontWeight="600" fill={INK}>
                {needed}
              </FitText>
            ) : null}
            {brief.budget.trim() ? (
              <FitText x="370" y={needed ? 698 : 686} size={11} width={74} fontStyle="italic" fill={INK}>
                {cut(budgetText(brief), 24)}
              </FitText>
            ) : null}
            {brief.notes.trim() || brief.inspirationLink.trim() ? (
              <path d="M340 710q6-5 12 0t12 0 12 0 12 0M340 721q6-5 12 0t12 0 12 0" fill="none" stroke={INK} strokeWidth="1.1" strokeLinecap="round" />
            ) : null}
            <path d="M370 654 366 666" stroke="#8B8F9C" strokeWidth="1.4" />
            <circle cx="371" cy="652" r="4.6" fill="#C8143C" />
            <circle cx="369.6" cy="650.6" r="1.4" fill="#FFFFFF" opacity=".7" />
          </motion.g>
        ) : null}
      </AnimatePresence>

      {/* Height tape and chalked sizes */}
      <AnimatePresence>
        {measuring ? (
          <motion.g key="tape" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
            <rect x="556" y="34" width="34" height="846" fill="#F5CE47" />
            {Array.from({ length: 22 }, (_, i) => (i + 1) * 10).map((cm) => (
              <g key={cm} stroke={INK} strokeWidth="1.2">
                <path d={`M556 ${heightY(cm)}h14M556 ${heightY(cm - 5)}h8`} />
                <text x="587" y={heightY(cm) + 4} textAnchor="end" stroke="none" fill={INK} fontFamily={SERIF} fontWeight="600" fontSize="11">
                  {cm}
                </text>
              </g>
            ))}
            <rect x="552" y="872" width="42" height="12" rx="1.5" fill="url(#metal)" />
            {brief.heightCm !== null ? (
              <motion.path
                d="M100 0H250M350 0H594"
                stroke={PAPER}
                strokeWidth="2.4"
                strokeDasharray="9 6"
                initial={{ y: 880 }}
                animate={{ y: heightY(brief.heightCm) }}
                transition={still ? { duration: 0 } : { type: "spring", stiffness: 240, damping: 26 }}
              />
            ) : null}
            {(
              [
                [brief.topSize, "Top", 262, 104],
                [brief.bottomSize, "Bottom", 590, 172],
                [brief.shoeSize, "Shoes", 876, 0]
              ] as const
            ).map(([size, label, y, to]) =>
              size.trim() ? (
                <g key={label}>
                  <text x="58" y={y + 5} textAnchor="end" fill={PAPER} fontFamily={SERIF} fontStyle="italic" fontSize="17">
                    {`${label} ${size.trim().slice(0, 8)}`}
                  </text>
                  {to ? <path d={`M66 ${y}H${to}M${to - 7} ${y - 4}l7 4-7 4`} fill="none" stroke={PAPER} strokeWidth="1.4" /> : null}
                </g>
              ) : null
            )}
          </motion.g>
        ) : null}
      </AnimatePresence>

      {/* Hang tag with the appointment */}
      <AnimatePresence initial={false}>
        {tag ? (
          <motion.g
            key="tag"
            style={{ originX: 0.1, originY: 0 }}
            initial={still ? { opacity: 0 } : { opacity: 0, rotate: -46 }}
            animate={{ opacity: 1, rotate: 0 }}
            exit={{ opacity: 0, rotate: 30 }}
            transition={{ type: "spring", stiffness: 60, damping: 5 }}
          >
            <path d="M302 378C318 398 352 392 372 424" fill="none" stroke="#F5CE47" strokeWidth="1.8" />
            <path d="M350 412h44l16 18v102a5 5 0 0 1-5 5h-66a5 5 0 0 1-5-5V430Z" fill="#FBF6E9" stroke={INK} strokeOpacity=".4" strokeWidth="1" />
            <circle cx="372" cy="426" r="5" fill="#3B1D59" stroke="#C9A24A" strokeWidth="2.2" />
            <motion.g key={`${tag.day} ${tag.time}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE }}>
              {[tag.day.split(" ")[0], tag.day.split(" ").slice(1).join(" ")].map((line, i) => (
                <text key={line} x="372" y={460 + i * 16} textAnchor="middle" fontFamily={SERIF} fontWeight="600" fontSize="11.4" fill={INK} style={{ fontVariantNumeric: "lining-nums" }}>
                  {line}
                </text>
              ))}
              <FitText x="372" y="511" size={22} width={62} fontWeight="700" fill="#5B2A86" className="lining-nums">
                {tag.time}
              </FitText>
            </motion.g>
          </motion.g>
        ) : null}
      </AnimatePresence>
    </g>
  );
}
