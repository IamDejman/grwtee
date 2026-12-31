"use client";

import { useRef } from "react";

/** Opens the phone's or computer's photo picker. Put `input` anywhere on the page. */
export function usePhotoPicker(onPick: (files: File[]) => void, multiple = true) {
  const ref = useRef<HTMLInputElement>(null);
  const input = (
    <input
      ref={ref}
      type="file"
      multiple={multiple}
      hidden
      // Without HEIC in the list, an iPhone hands its photos over as JPEG.
      accept="image/jpeg,image/png,image/webp"
      onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        e.target.value = ""; // So the same photo can be picked again.
        if (files.length) onPick(files);
      }}
    />
  );
  return { input, open: () => ref.current?.click() };
}
