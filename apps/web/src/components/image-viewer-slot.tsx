'use client';

import { useState } from 'react';
import { ImageViewer, type ImageViewerTarget } from './ImageViewer';

/**
 * State helper for pages with several photos: spread `onOpen` onto a clickable
 * element and render `<ImageViewerSlot ... />`. Only one picture is open at a
 * time.
 */
export function useImageViewer() {
  const [target, setTarget] = useState<ImageViewerTarget | null>(null);
  return {
    open: (url: string, label: string) => setTarget({ url, label }),
    close: () => setTarget(null),
    target,
  };
}

export function ImageViewerSlot({ viewer }: { viewer: ReturnType<typeof useImageViewer> }) {
  return <ImageViewer target={viewer.target} onClose={viewer.close} />;
}

/**
 * Small button next to a photo: "Profilbild anzeigen" / "Foto anzeigen". The
 * photo itself keeps its own job (page navigation, selection, upload), so
 * opening the large picture never competes with it.
 */
export function ImageViewerButton({
  url,
  label,
  text = 'Profilbild anzeigen',
  onOpen,
  className = '',
}: {
  url: string | null | undefined;
  /** Caption shown in the enlarged view, e.g. "Profilbild von Anna". */
  label: string;
  text?: string;
  onOpen: (url: string, label: string) => void;
  className?: string;
}) {
  if (!url) return null;
  return (
    <button
      type="button"
      aria-label={`${label} groß anzeigen`}
      onClick={(event) => {
        event.stopPropagation();
        onOpen(url, label);
      }}
      className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-bold text-primary transition hover:bg-primary-fixed/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${className}`}
    >
      <span aria-hidden>🔍</span>
      {text}
    </button>
  );
}
