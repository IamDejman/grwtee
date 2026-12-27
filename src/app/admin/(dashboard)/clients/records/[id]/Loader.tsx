"use client";

import { useEffect, useState } from "react";
import { Panel, SkeletonRows } from "@/components/admin/ui";
import { answer } from "@/components/agreement/api";
import { EditorHeader } from "@/components/stylist/FormParts";
import { adminFetch } from "@/lib/adminFetch";
import type { RecordView } from "@/lib/clients/types";
import { clientMessage } from "../../message";
import { Editor } from "./Editor";
import { lastSave } from "./useAutosave";

export function Loader({ id, tab }: { id: string; tab: string }) {
  const [view, setView] = useState<RecordView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    lastSave()
      .then(() => answer<{ data: RecordView }>(adminFetch(`/api/admin/clients/records/${id}`)))
      .then(({ data }) => current && setView(data))
      .catch((err: unknown) => current && setError(clientMessage(err)));
    return () => {
      current = false;
    };
  }, [id]);

  if (view) return <Editor first={view} firstTab={tab} />;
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
