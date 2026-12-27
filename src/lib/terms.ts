export const TERMS_TITLE = "Terms & Conditions";

/** The day the wording below last changed. Update it with every change. */
export const TERMS_UPDATED = "2026-12-27T12:00:00Z";

/** A string is a paragraph, an array is a bullet list. */
type TermsBlock = string | string[];

/** Used by the /terms page and its PDF, so the two always say the same thing. */
export const TERMS: { title: string; blocks: TermsBlock[] }[] = [
  {
    title: "What these terms cover",
    blocks: [
      "These terms apply to every service you book with GRWTEE (GRWTEE FASHION, registered in Nigeria, BN 7579254).",
      "Contract Styling clients also sign an agreement. If it differs from this page, the agreement applies. An offer with its own terms follows the terms shown when you book it."
    ]
  },
  {
    title: "Booking",
    blocks: [
      "Book a 30 minute call at grwtee.com/book. You can move or cancel the call any time before it starts, using the link in your confirmation email. You must be 18 or over."
    ]
  },
  {
    title: "Lookbooks",
    blocks: [
      [
        "We deliver lookbooks 6 to 10 working days after booking. Express styling takes 1 to 3 working days and costs 20% more.",
        "You can ask for up to 3 rounds of revisions per booking.",
        "Buy recommended pieces within 24 hours. If something sells out after that, finding an alternative costs extra.",
        "Late replies from you can delay delivery."
      ]
    ]
  },
  {
    title: "Contract Styling",
    blocks: [
      [
        "You choose one package for each month, or pay for three months in advance.",
        "It does not renew automatically. To continue, choose your package and pay at least 5 working days before the next month starts.",
        "Sessions are in person, at your home in Lagos State or another place we agree. Book them all within the first 7 days of your month.",
        "Looks you don't use by the end of the month expire. They are not carried over or refunded, unless we cancelled, a supplier delayed an item you approved and paid for on time, or your agreement says otherwise.",
        "Extra looks and extra time are agreed in writing first and charged separately."
      ]
    ]
  },
  {
    title: "Sourcing",
    blocks: [
      [
        "We buy nothing until you have approved the item and price in writing and paid for it.",
        "We buy on your behalf. The sale is between you and the shop, so returns and refunds depend on the shop.",
        "We add no mark-up. Our sourcing fee is 7.5% of the price for items sourced in Nigeria and 15% for international items, on top of the cost.",
        "Once we have bought an item, its sourcing fee is not refundable, unless we bought something different from what you approved.",
        "On Contract Styling, the fee also applies if you buy an item we proposed directly from the shop within 30 days.",
        "You pay delivery, customs, alterations and similar costs at cost.",
        "We refund any purchase money we don't spend, in full."
      ]
    ]
  },
  {
    title: "Personal Shopping",
    blocks: [
      [
        "You pay a base fee in advance for our time and guidance. Time runs from the agreed start.",
        "There is no sourcing fee on items you pay for yourself in the shop. The fee in section 5 applies to anything we pay for, order or collect for you."
      ]
    ]
  },
  {
    title: "Travel outside Lagos State",
    blocks: [
      "You pay transport, accommodation and other reasonable travel costs for us and any assistant we agree. We agree them in writing, and they are paid before we travel. If you cancel or reschedule after travel is booked, you cover what we can't get back."
    ]
  },
  {
    title: "Payment",
    blocks: [
      [
        "Payment is due in full before we start.",
        "VAT, where it applies, is added to your invoice.",
        "Contract Styling and sourcing are paid by bank transfer, to the account on your invoice.",
        "Requests beyond what we agreed are charged separately.",
        "If you disagree with a charge, tell us in writing within 7 days of the invoice."
      ]
    ]
  },
  {
    title: "Moving or missing a session",
    blocks: [
      [
        "You can move an in-person session once, free, with at least 48 hours' notice by email or WhatsApp. On Contract Styling, the new date must be in the same month.",
        "With less notice, or if you miss it, the session counts as used. The same applies if you haven't arrived or contacted us within 45 minutes of the start.",
        "For Personal Shopping, there is no charge with at least 48 hours' notice. 24 to 48 hours' notice is charged at 50% of the base fee. Less than 24 hours' notice, or a missed session, is charged in full.",
        "If we have to move a session, we will offer you another date. On Contract Styling, if we can't deliver the affected looks within 30 days after your month ends, you can choose a refund or a credit."
      ]
    ]
  },
  {
    title: "Cancelling and refunds",
    blocks: [
      [
        "Before your start date, we refund your styling fee less a charge: 10% if you cancel 7 days or more before, 30% if you cancel later. Your start date is the first day of your first month or, for a one-off booking, the day we agreed to start.",
        "After your start date, the styling fee is not refundable, unless we can't deliver, or your agreement or the law gives you a refund.",
        "Personal Shopping follows section 9. If we cancel and can't agree a new date, we refund it in full.",
        "Ending Contract Styling early takes at least 14 days' written notice and ends at the close of the month the notice runs out in. Months that haven't started are refunded less 20%. If we end it with notice, or you end it because we broke the agreement, we refund undelivered looks and months that haven't started, with no charge.",
        "We pay refunds within 10 working days, to the account that paid."
      ]
    ]
  },
  {
    title: "Your clothes",
    blocks: [
      "We take reasonable care of everything we handle. Tell us in writing about any loss or damage within 72 hours of the session or delivery. For Contract Styling, your agreement sets out what we cover and the limits."
    ]
  },
  {
    title: "Your information",
    blocks: [
      [
        "When you book or become a client, we keep your details confidential and handle them under the Nigeria Data Protection Act 2023.",
        "We use them only to provide our services and meet our legal duties. We never sell them.",
        "We share them only with assistants, shops and service providers who need them. Some are outside Nigeria, including the companies that run our website, calendar and email.",
        "If you are a Contract Styling client, we keep your details no longer than 12 months after your agreement ends, unless the law requires it.",
        "You can ask for a copy, a correction or deletion at any time: book@grwtee.com."
      ]
    ]
  },
  {
    title: "Photos",
    blocks: [
      "If you sign an agreement with us, we may share images of your looks on our website, social media, portfolio and adverts. We won't show your face, name or home, or use a testimonial, without your separate written consent. You can withdraw consent at any time, and we will remove the content from our channels within 7 days."
    ]
  },
  {
    title: "Our work",
    blocks: [
      "Lookbooks, mood boards and styling concepts belong to GRWTEE. They are for your personal use, not for resale or commercial use without our consent."
    ]
  },
  {
    title: "Using our app",
    blocks: [
      [
        "New accounts are reviewed by your stylist before you can use the app. Keep your sign-in details to yourself; you're responsible for what happens on your account.",
        "You're responsible for the comments, messages and photos you add. There is no place in the app for content that is abusive, hateful, sexual, violent, illegal or that infringes someone else's rights, and no tolerance for harassing other people.",
        "You can report content and block other people from within the app. We review reports, and may remove content or close accounts that break these terms.",
        "Virtual try-on, auto-tagging and background removal use outside AI services and can get things wrong. Their results are a guide, not a promise of fit, colour or availability. Our Privacy Policy (grwtee.com/privacy) says what they receive.",
        "You can delete your account at any time in Profile > Privacy & data, or at grwtee.com/delete-account."
      ]
    ]
  },
  {
    title: "The law",
    blocks: [
      "Nigerian law applies. Nothing here takes away a right you have by law, including your right to complain to the Federal Competition and Consumer Protection Commission or the Nigeria Data Protection Commission."
    ]
  }
];
