"use client";

import { useState } from "react";
import { Panel, SkeletonRows } from "@/components/admin/ui";
import { useFirst, useHydrated } from "@/components/admin/useFirst";
import { answer } from "@/components/agreement/api";
import { EditorHeader } from "@/components/stylist/FormParts";
import { adminFetch } from "@/lib/adminFetch";
import type { RecordView } from "@/lib/clients/types";
import { clientMessage } from "../../message";
import { Editor } from "./Editor";

export function Loader({ id, tab, first }: { id: string; tab: string; first: RecordView | null }) {
  const [loaded, setLoaded] = useState<RecordView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hydrated = useHydrated();
  const view =
    useFirst(first, () =>
      answer<{ data: RecordView }>(adminFetch(`/api/admin/clients/records/${id}`))
        .then(({ data }) => setLoaded(data))
        .catch((err: unknown) => setError(clientMessage(err)))
    ) ?? loaded;

  if (view && hydrated) return <Editor first={view} firstTab={tab} />;
  return (
    <>
      <EditorHeader backHref="/admin/clients" backLabel="Back to clients" title="Client" actions={null} />
      {error ? (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">
          {error}
        </p>
      ) : (
        <Panel>
          <SkeletonRows />
        </Panel>
      )}
    </>
  );
}
