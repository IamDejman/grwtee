"use client";

import { parsePhoneNumberFromString } from "libphonenumber-js";
import { useState } from "react";
import { Panel } from "@/components/admin/ui";
import { ShareLink } from "@/components/agreement/ShareLink";
import { timeOf } from "@/components/agreement/SignedLine";
import { WitnessForm } from "@/components/agreement/WitnessForm";
import { Button } from "@/components/ui/Button";
import type { Role } from "@/lib/agreement/document";
import { isWitness, mayStart, principalOf, ROLE_NAMES, type AdminView } from "@/lib/agreement/flow";

const ORDER: Role[] = ["client", "client_witness", "stylist", "stylist_witness"];

type WitnessRole = "client_witness" | "stylist_witness";

/** Everyone who signs, in order, and the link for whoever is next. */
export function People({
  view,
  onWitness,
  onRemind
}: {
  view: AdminView;
  onWitness: (role: WitnessRole, witness: { name: string; email: string }) => Promise<void>;
  onRemind: (partyId: string) => Promise<void>;
}) {
  const [naming, setNaming] = useState<Role | null>(null);
  const [reminding, setReminding] = useState<string | null>(null);
  const signed = view.signatures.map((s) => s.role);

  const emailButton = (partyId: string, label: string) => (
    <Button
      size="sm"
      variant="ghost"
      className="min-h-11"
      loading={reminding === partyId}
      onClick={async () => {
        setReminding(partyId);
        await onRemind(partyId);
        setReminding(null);
      }}
    >
      {label}
    </Button>
  );

  return (
    <Panel title={view.status === "completed" ? "Who signed" : "Who signs"}>
      <ol className="space-y-7">
        {ORDER.filter((role) => view.roles.includes(role)).map((role) => {
          const party = view.parties.find((p) => p.role === role);
          const signature = view.signatures.find((s) => s.role === role);
          const live = view.status === "sent" && !signature;
          const turn = live && mayStart(role, signed);
          const principal = view.parties.find((p) => p.role === principalOf(role))?.name ?? ROLE_NAMES[principalOf(role)];
          const state = signature
            ? `Signed ${timeOf(signature.signedAt)}`
            : !live
              ? "Didn't sign"
              : !turn
                ? `Signs after ${role === "stylist" ? "the client" : principal}`
                : role === "stylist"
                  ? "Your turn to sign"
                  : !party
                    ? "Not named yet"
                    : party.opened
                      ? "Opened, not signed"
                      : "Not opened yet";

          return (
            <li key={role} className="space-y-3 text-base text-atelier-ink">
              <div>
                <h3 className="font-semibold">{ROLE_NAMES[role]}</h3>
                {party ? (
                  <p className="[overflow-wrap:anywhere]">
                    {signature?.name ?? party.name}
                    <br />
                    {party.email}
                  </p>
                ) : null}
                <p className={signature ? "font-medium text-green-dark" : "text-atelier-muted"}>{state}</p>
              </div>
              {turn && party?.link ? (
                <>
                  <ShareLink
                    key={party.link}
                    link={party.link}
                    whatsapp={role === "client" ? parsePhoneNumberFromString(view.values.client_whatsapp ?? "", "NG")?.number : undefined}
                    message={
                      role === "client"
                        ? "Here's your agreement with GRWTEE to read and sign:"
                        : `Please witness ${principal}'s signature on an agreement with GRWTEE:`
                    }
                  />
                  {emailButton(party.id, "Email a reminder")}
                </>
              ) : null}
              {view.status === "completed" && role === "client" && party ? emailButton(party.id, "Email their copy") : null}
              {live && isWitness(role) ? (
                naming === role ? (
                  <WitnessForm
                    autoFocus
                    cta={turn ? "Send to witness" : "Save witness"}
                    onSend={async (witness) => {
                      await onWitness(role, witness);
                      setNaming(null);
                    }}
                    onCancel={() => setNaming(null)}
                  />
                ) : (
                  <Button size="sm" variant={party ? "ghost" : "outline"} className="min-h-11" onClick={() => setNaming(role)}>
                    {party ? "Change witness" : "Add witness"}
                  </Button>
                )
              ) : null}
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
