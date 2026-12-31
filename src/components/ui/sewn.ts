// Class names on their own, so server components can use them: a "use client" file only hands them references.

/** A woven label sewn on at both ends: the main button. */
export const labelClass =
  "sewn-label relative inline-flex min-h-14 items-center rounded-[3px] bg-[#FBF6E9] px-9 py-2 max-[359px]:px-6 text-balance text-center font-accent text-lg font-semibold leading-tight text-mat-deep transition-transform duration-200 active:scale-[0.98]";

/** The same label in purple, for paper and pale cloth. */
export const darkLabelClass =
  "sewn-label relative inline-flex min-h-12 items-center rounded-[3px] bg-mat-deep px-8 py-2 text-left font-accent text-base font-semibold leading-tight text-[#FBF6E9] transition-transform duration-200 active:scale-[0.98] [--stitch:#F5CE47]";

export const textLinkClass =
  "inline-flex min-h-11 min-w-11 items-center font-body text-base text-chalk underline decoration-chalk/50 decoration-dashed underline-offset-[6px] transition-colors hover:text-thread hover:decoration-thread disabled:opacity-50";
