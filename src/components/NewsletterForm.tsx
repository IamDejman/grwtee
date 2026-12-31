"use client";

import { useState } from "react";
import { useTurnstile } from "@/components/security/useTurnstile";
import { trackEvent } from "@/lib/analytics";

export function NewsletterForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">(
    "idle"
  );
  const [message, setMessage] = useState<string | null>(null);
  const captcha = useTurnstile();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;
    if (!captcha.ready) {
      captcha.arm();
      setStatus("error");
      setMessage("Finishing a quick check. Try again in a moment.");
      return;
    }
    setStatus("loading");
    setMessage(null);

    try {
      const res = await fetch("/api/newsletter/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, turnstileToken: captcha.token })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setStatus("error");
        setMessage(data.error || "Something went wrong. Try again.");
        return;
      }
      trackEvent("newsletter_subscribe");
      setStatus("success");
      setMessage(data.message || "Check your inbox to confirm.");
      setEmail("");
    } catch {
      setStatus("error");
      setMessage("Network error. Try again.");
    } finally {
      captcha.reset();
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <label htmlFor="newsletter-email" className="block text-sm font-medium text-cream">
        Join the list
      </label>
      <div className="flex gap-2">
        <input
          id="newsletter-email"
          type="email"
          name="email"
          autoComplete="email"
          spellCheck={false}
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onFocus={captcha.arm}
          placeholder="you@example.com"
          disabled={status === "loading"}
          className="min-w-0 flex-1 rounded-full border border-cream/50 bg-cream/10 px-4 py-2 text-base text-cream placeholder:text-cream/70 lg:text-sm focus:border-gold-light focus:outline-none focus:ring-1 focus:ring-gold-light disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={status === "loading"}
          className="min-h-11 rounded-full bg-gold-light px-4 py-2 sm:px-5 text-sm font-semibold text-purple-dark transition hover:bg-cream disabled:opacity-60"
        >
          {status === "loading" ? "Sending…" : "Subscribe"}
        </button>
      </div>
      {captcha.widget}
      {message && (
        <p
          className={`text-xs ${
            status === "success" ? "text-gold-light" : "text-red-300"
          }`}
          role="status"
        >
          {message}
        </p>
      )}
    </form>
  );
}
