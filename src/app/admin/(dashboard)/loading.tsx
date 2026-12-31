import { Panel, SkeletonRows } from "@/components/admin/ui";

/** Shown the moment a menu link is pressed, while the page is on its way. */
export default function Loading() {
  return (
    <Panel>
      <SkeletonRows />
    </Panel>
  );
}
