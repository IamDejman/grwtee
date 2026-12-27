import Link from "next/link";

export const metadata = {
  title: "Payment & Policies",
  description: "How to pay GRWTEE, refunds, moving a session, sourcing fees and lookbook timelines."
};

export default function PaymentPage() {
  return (
    <div className="pattern-light">
      <div className="container-shell py-16">
        <h1 className="font-heading text-[28px] font-semibold leading-[36px] text-purple-dark md:text-[40px] md:leading-[48px]">
          Payment & Policies
        </h1>

        <div className="mt-8 space-y-8">
          <section className="rounded-xl bg-white p-6 shadow-md ring-1 ring-gray-medium/60">
            <h2 className="font-accent text-sm font-semibold tracking-wider text-green-dark">
              How to pay
            </h2>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <div>
                <p className="font-semibold text-gray-dark">Naira Payments</p>
                <ul className="mt-2 text-sm text-gray-dark/85">
                  <li>Bank: Taj Bank</li>
                  <li>Account Name: GRWTEE Fashion</li>
                  <li>Account Number: 0012481623</li>
                </ul>
              </div>
              <div>
                <p className="font-semibold text-gray-dark">USD Payments</p>
                <ul className="mt-2 text-sm text-gray-dark/85">
                  <li>Platform: Cashapp</li>
                  <li>Handle: $Nifemi31</li>
                </ul>
              </div>
            </div>
            <p className="mt-3 text-sm text-gray-dark/85">
              Contract Styling and sourcing are paid by bank transfer, to the account on your invoice.
            </p>
            <p className="mt-3 text-sm text-gray-dark/85">
              Contact: <a className="font-semibold text-green-dark" href="mailto:book@grwtee.com">book@grwtee.com</a>
            </p>
          </section>

          <section className="rounded-xl bg-white p-6 shadow-md ring-1 ring-gray-medium/60">
            <h2 className="font-accent text-sm font-semibold tracking-wider text-green-dark">
              When to pay
            </h2>
            <ul className="mt-3 list-disc space-y-2 pl-6 text-sm text-gray-dark/85">
              <li>Payment is due in full before we start.</li>
              <li>Send proof of payment to book@grwtee.com to confirm your booking.</li>
              <li>VAT, where it applies, is added to your invoice.</li>
              <li>
                By paying, you agree to our{" "}
                <Link className="font-semibold text-green-dark" href="/terms">Terms & Conditions</Link>.
              </li>
            </ul>
          </section>

          <section className="rounded-xl bg-white p-6 shadow-md ring-1 ring-gray-medium/60">
            <h2 className="font-accent text-sm font-semibold tracking-wider text-green-dark">
              Refunds
            </h2>
            <ul className="mt-3 list-disc space-y-2 pl-6 text-sm text-gray-dark/85">
              <li>Cancel 7 days or more before your start date: refunded less 10%.</li>
              <li>Cancel later, but before your start date: refunded less 30%.</li>
              <li>After your start date: not refundable, unless we can&apos;t deliver, or your agreement or the law gives you a refund.</li>
              <li>Personal Shopping has its own charges, under &ldquo;Moving a session&rdquo;.</li>
              <li>Refunds are paid within 10 working days, to the account that paid.</li>
            </ul>
          </section>

          <section className="rounded-xl bg-white p-6 shadow-md ring-1 ring-gray-medium/60">
            <h2 className="font-accent text-sm font-semibold tracking-wider text-green-dark">
              Moving a session
            </h2>
            <ul className="mt-3 list-disc space-y-2 pl-6 text-sm text-gray-dark/85">
              <li>Move an in-person session once, free, with at least 48 hours&apos; notice.</li>
              <li>With less notice, or if you miss it, the session counts as used.</li>
              <li>Moving or cancelling Personal Shopping: no charge with at least 48 hours&apos; notice, 50% of the base fee with 24 to 48 hours, the full fee with less.</li>
            </ul>
          </section>

          <section className="rounded-xl bg-white p-6 shadow-md ring-1 ring-gray-medium/60">
            <h2 className="font-accent text-sm font-semibold tracking-wider text-green-dark">
              Sourcing and Personal Shopping
            </h2>
            <ul className="mt-3 list-disc space-y-2 pl-6 text-sm text-gray-dark/85">
              <li>We buy nothing until you have approved it and paid for it.</li>
              <li>Sourcing fee: 7.5% in Nigeria, 15% international, on top of the item&apos;s cost.</li>
              <li>Personal Shopping: a base fee paid in advance. No sourcing fee on items you pay for yourself in the shop.</li>
              <li>Delivery, customs and alterations are charged at cost.</li>
              <li>Purchase money we don&apos;t spend is refunded in full.</li>
            </ul>
          </section>

          <section className="rounded-xl bg-white p-6 shadow-md ring-1 ring-gray-medium/60">
            <h2 className="font-accent text-sm font-semibold tracking-wider text-green-dark">
              Lookbooks
            </h2>
            <ul className="mt-3 list-disc space-y-2 pl-6 text-sm text-gray-dark/85">
              <li>Standard: 6 to 10 working days after booking.</li>
              <li>Express: 1 to 3 working days, 20% more.</li>
              <li>Up to 3 rounds of revisions per booking.</li>
              <li>Buy recommended pieces within 24 hours. Finding alternatives after that costs extra.</li>
            </ul>
          </section>

          <section className="rounded-xl bg-white p-6 shadow-md ring-1 ring-gray-medium/60">
            <h2 className="font-accent text-sm font-semibold tracking-wider text-green-dark">
              Travel outside Lagos State
            </h2>
            <p className="mt-3 text-sm text-gray-dark/85">
              You pay transport, accommodation and other reasonable travel costs, agreed in writing and paid before we travel.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}


