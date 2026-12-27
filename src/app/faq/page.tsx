import Link from "next/link";
import { FaqSection } from "@/components/faq/FaqAccordion";

export const metadata = {
  title: "Frequently Asked Questions",
  description: "Answers to common questions about GRWTEE services, booking, and policies."
};

const about = [
  {
    q: "What is GRWTEE?",
    a: "GRWTEE stands for Get Ready With Tee. We are a professional styling service that primarily offers virtual styling for convenience, but we also provide physical styling on request."
  },
  {
    q: "Do you sell clothes?",
    a: "No. We can source and buy pieces for you, with your approval, but the sale is between you and the shop."
  },
  {
    q: "Do you only style African brands?",
    a: "No. While we are passionate about promoting and showcasing African designers, we style across both local and international brands to suit your needs and preferences."
  }
];

const booking = [
  {
    q: "Are you available to travel?",
    a: "Yes. For appointments outside Lagos State, you pay our travel costs, agreed in writing before we travel."
  },
  {
    q: "How do I book your services?",
    a: "Book a 30 minute call at grwtee.com/book, by Google Meet or WhatsApp. You can also email book@grwtee.com."
  },
  {
    q: "Do you offer express styling?",
    a: "Yes. Express styling is available at an additional cost for urgent or last-minute bookings."
  },
  {
    q: "Can I retain you for regular styling?",
    a: "Yes, with Contract Styling. You choose a package with a set number of looks and pay by the month, or for three months in advance. It does not renew automatically."
  }
];

const payment = [
  {
    q: "What happens if I need to cancel my booking?",
    a: "If you cancel before your start date, we refund your fee less a charge: 10% if it is 7 days or more away, 30% if it is sooner. After your start date the fee is not refundable, unless we can't deliver, or your agreement or the law gives you a refund. Personal Shopping has its own charges, on our Payment page."
  },
  {
    q: "Can I reschedule a session?",
    a: "Yes, once, free, with at least 48 hours' notice. With less notice, or if you miss it, the session counts as used. Personal Shopping has its own charges, on our Payment page."
  },
  {
    q: "What happens to looks I don't use?",
    a: "On Contract Styling, unused looks expire at the end of the month. They are not carried over or refunded, unless we cancelled or your agreement says otherwise."
  },
  {
    q: "What are your payment terms?",
    a: "Payment is due in full before we start."
  },
  {
    q: "What payment methods do you accept?",
    a: "Bank transfer in naira, or Cash App in US dollars. Contract Styling and sourcing are paid by bank transfer, to the account on your invoice. The details are on our Payment page."
  },
  {
    q: "What does sourcing cost?",
    a: "The price of the item, plus a sourcing fee of 7.5% in Nigeria or 15% for international items, plus delivery and similar costs. We buy nothing until you have approved it and paid for it."
  },
  {
    q: "How long does it take to receive my lookbook?",
    a: "6 to 10 working days. Express styling takes 1 to 3 working days and costs 20% more."
  },
  {
    q: "Can I get revisions on my lookbook?",
    a: "Yes, up to a maximum of 3 rounds of revisions per booking."
  },
  {
    q: "Who pays for travel costs for physical styling?",
    a: "You do, for appointments outside Lagos State. That covers transport, accommodation and other reasonable travel costs, paid before we travel."
  },
  {
    q: "What do you do with my details?",
    a: "We use them only to provide our services and meet our legal duties, and we never sell them. You can ask for a copy, a correction or deletion at any time."
  }
];

const allFaqs = [
  { section: "About GRWTEE", items: about },
  { section: "Booking & Services", items: booking },
  { section: "Payment & Policies", items: payment }
];

export default function FAQPage() {
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: allFaqs.flatMap(({ items }) =>
      items.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.a
        }
      }))
    )
  };

  return (
    <div className="pattern-light">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <div className="container-shell py-16">
        <h1 className="animate-fade-in-up font-heading text-[28px] font-semibold leading-[36px] text-purple-dark md:text-[40px] md:leading-[48px]">
          Frequently Asked Questions
        </h1>
        <p className="mt-2 font-body text-base text-gray-dark/80">
          Find answers to common questions about our services and policies.
        </p>

        <FaqSection title="ABOUT GRWTEE" items={about} sectionIndex={0} />
        <FaqSection title="BOOKING & SERVICES" items={booking} sectionIndex={1} />
        <FaqSection title="PAYMENT & POLICIES" items={payment} sectionIndex={2} />

        <div className="mt-12 animate-fade-in-up rounded-xl bg-green-dark p-8 text-center text-white">
          <h2 className="font-heading text-2xl font-semibold">
            Can’t find what you’re looking for?
          </h2>
          <p className="mt-2 text-white/90">
            We’re here to help. Reach out with any questions.
          </p>
          <Link
            href="/contact"
            className="mt-4 inline-flex rounded-full bg-gold px-8 py-3 font-accent font-semibold text-gray-dark transition hover:bg-gold-light"
          >
            Contact Us
          </Link>
        </div>
      </div>
    </div>
  );
}
