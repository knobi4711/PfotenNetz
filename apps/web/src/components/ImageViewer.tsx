'use client';

import Image from 'next/image';
import { useState } from 'react';
import { useDialogFocus } from '../lib/dialog-focus';
import { Portal } from './Portal';

export interface ImageViewerTarget {
  /** Display URL (signed for private buckets). */
  url: string;
  /** What the picture shows, e.g. "Profilfoto von Anna" or "Foto von Bello". */
  label: string;
}

/**
 * Dialog that shows a profile or pet photo enlarged.
 *
 * Follows the app's dialog pattern: rendered through `Portal` into
 * `document.body`, focus trapped inside, Escape and a click on the backdrop
 * close it, focus returns to the photo that opened it. `alt` carries the same
 * label, so screen-reader users get the full description either way.
 */
export function ImageViewer({
  target,
  onClose,
}: {
  target: ImageViewerTarget | null;
  onClose: () => void;
}) {
  const open = target !== null;
  const panelRef = useDialogFocus(open, onClose);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const failed = target !== null && failedUrl === target.url;

  if (!open || target === null) return null;

  return (
    <Portal>
      <div
        className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4"
        onClick={onClose}
      >
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={target.label}
          tabIndex={-1}
          className="relative flex h-full w-full max-w-5xl flex-col items-center justify-center outline-none"
          onClick={(event) => event.stopPropagation()}
        >
          <p className="sr-only" id="image-viewer-caption">
            {target.label}
          </p>
          {failed ? (
            <p className="rounded-xl bg-surface-container-lowest p-4 text-sm font-bold text-on-surface">
              Das Bild konnte nicht geladen werden. Bitte versuche es später erneut.
            </p>
          ) : (
            <span className="relative block h-[min(80vh,calc(100vh-8rem))] w-full">
              <Image
                src={target.url}
                alt={target.label}
                fill
                unoptimized
                sizes="100vw"
                className="object-contain"
                onError={() => setFailedUrl(target.url)}
              />
            </span>
          )}
          <p aria-hidden className="mt-4 text-sm font-bold text-white">
            {target.label}
          </p>
          <button
            type="button"
            data-autofocus
            aria-label="Großes Bild schließen"
            onClick={onClose}
            className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-2xl font-bold text-on-surface transition hover:bg-white"
          >
            ×
          </button>
        </div>
      </div>
    </Portal>
  );
}
