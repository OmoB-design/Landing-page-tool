"use client";

import { useMutation } from "@tanstack/react-query";
import { type DragEvent, useRef, useState } from "react";
import { toast } from "@/components/app/toaster";

import { SortableList } from "@/components/app/sortable-list";
import { CloseIcon, ImageIcon, PlusIcon } from "@/components/ui/icons";
import { Spinner } from "@/components/ui/spinner";
import { apiFetch } from "@/lib/api/client";
import { UPLOADABLE, prepareUpload, uploadable } from "@/lib/pages/images";
import { cn } from "@/lib/utils";
import {
  MAX_PHOTOS,
  type ProductPhoto,
  productPhotosSchema,
} from "@/lib/validators/product";

/** The square tiles (Figma Brands Details): four to a row, 16 px apart, 6 px corners. */
const GRID = "grid grid-cols-3 gap-4 sm:grid-cols-4";
const TILE =
  "relative flex aspect-square items-center justify-center overflow-hidden rounded-sm bg-foreground-01";

/**
 * A product's photos (B15.4a, D166): added from the computer (PNG, JPEG or WebP, made smaller in
 * the browser first), removed, and reordered by dragging; the first is the main product shot
 * that pages show. Every change is saved at once; `onChange` hears the photos as saved (the
 * wizard refreshes what it knows about the product).
 */
export function ProductPhotos({
  productId,
  photos: initial,
  onChange,
}: {
  productId: string;
  photos: ProductPhoto[];
  onChange?: (photos: ProductPhoto[]) => void;
}) {
  const [photos, setPhotos] = useState(initial);
  const [uploading, setUploading] = useState(0);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const url = `/api/products/${productId}/photos`;

  const saved = (next: ProductPhoto[]) => {
    setPhotos(next);
    onChange?.(next);
  };

  const order = useMutation({
    mutationFn: (next: ProductPhoto[]) =>
      apiFetch(url, productPhotosSchema, {
        method: "PUT",
        body: JSON.stringify({ photos: next.map((p) => p.source_url) }),
      }),
    onMutate: (next) => {
      const before = photos;
      setPhotos(next);
      return { before };
    },
    onSuccess: ({ photos: next }) => saved(next),
    onError: (error, _next, context) => {
      if (context) setPhotos(context.before);
      toast.error(error.message);
    },
  });

  const add = async (files: File[]) => {
    const room = MAX_PHOTOS - photos.length - uploading;
    const usable = files.filter(uploadable);
    if (usable.length < files.length)
      toast.error("Photos must be PNG, JPEG or WebP.");
    if (usable.length > room)
      toast.error(`A product can have up to ${MAX_PHOTOS} photos.`);
    const chosen = usable.slice(0, Math.max(room, 0));
    if (chosen.length === 0) return;
    setUploading((n) => n + chosen.length);
    // One at a time, so they keep the order they were chosen in.
    for (const file of chosen) {
      try {
        const dataUrl = await prepareUpload(file);
        const { photos: next } = await apiFetch(url, productPhotosSchema, {
          method: "POST",
          body: JSON.stringify({ data_url: dataUrl }),
        });
        saved(next);
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Couldn't add that photo.",
        );
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    void add([...event.dataTransfer.files]);
  };

  const ids = photos.map((p) => p.source_url);
  const busy = order.isPending || uploading > 0;
  const full = photos.length + uploading >= MAX_PHOTOS;

  return (
    <div className="flex flex-col gap-3">
      <SortableList
        ids={ids}
        label="Product photos"
        noun="a photo"
        layout="grid"
        className={GRID}
        disabled={busy}
        itemName={(id) => `Photo ${ids.indexOf(id) + 1}`}
        onReorder={(next) =>
          order.mutate(
            next.map((id) => photos.find((p) => p.source_url === id)!),
          )
        }
        trailing={
          <>
            {Array.from({ length: uploading }, (_, n) => (
              <li key={n} className={TILE}>
                <Spinner className="size-4" label="Adding a photo" />
              </li>
            ))}
            {full ? null : (
              <li>
                <button
                  type="button"
                  onClick={() => input.current?.click()}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                  className={cn(
                    TILE,
                    "w-full flex-col gap-1.5 border border-dashed border-stroke bg-transparent text-type-caption-1 font-medium text-heading-04 transition-colors duration-150 ease-out outline-none hover:bg-foreground-01 hover:text-heading-01 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
                    dragging && "border-stroke-input-active bg-foreground-02",
                  )}
                >
                  <PlusIcon aria-hidden className="size-4" />
                  Add photos
                </button>
              </li>
            )}
          </>
        }
        renderItem={(id, handle, { dragging: lifted }) => {
          const index = ids.indexOf(id);
          const photo = photos[index]!;
          return (
            <div
              className={cn(
                TILE,
                "group/photo",
                lifted && "shadow-float ring-2 ring-ring",
              )}
            >
              <div
                {...handle}
                aria-label={`Photo ${index + 1}${index === 0 ? ", the main product shot" : ""}. Drag to reorder.`}
                className="flex size-full cursor-grab items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:cursor-grabbing"
              >
                {photo.url ? (
                  // Product photos are stored in the public assets bucket.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={photo.url}
                    alt={photo.alt ?? ""}
                    draggable={false}
                    className="pointer-events-none size-full object-contain"
                  />
                ) : (
                  <span className="flex flex-col items-center gap-1 p-2 text-center text-type-caption-2 text-caption-1">
                    <ImageIcon aria-hidden className="size-4" />
                    Not downloaded
                  </span>
                )}
              </div>
              {index === 0 ? (
                <span className="pointer-events-none absolute top-1.5 left-1.5 rounded-xsm bg-surface-primary px-1.5 py-0.5 text-type-caption-2 font-medium text-heading-02 shadow-panel">
                  Main
                </span>
              ) : null}
              <button
                type="button"
                aria-label={`Remove photo ${index + 1}`}
                disabled={busy}
                onClick={() =>
                  order.mutate(photos.filter((p) => p.source_url !== id))
                }
                className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-surface-primary text-heading-03 opacity-0 shadow-panel transition-opacity duration-150 ease-out outline-none group-hover/photo:opacity-100 hover:text-heading-01 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none motion-reduce:transition-none [@media(hover:none)]:opacity-100"
              >
                <CloseIcon aria-hidden className="size-3.5" />
              </button>
            </div>
          );
        }}
      />
      <input
        ref={input}
        type="file"
        accept={UPLOADABLE.join(",")}
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          void add([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
      />
      <p className="text-type-caption-1 font-medium text-heading-05">
        {photos.length === 0
          ? "No photos yet. Without them, pages keep the template's product shot."
          : photos.length === 1
            ? "This is the main product shot on pages. PNG, JPEG or WebP."
            : "Drag to reorder. The first is the main product shot on pages."}
      </p>
    </div>
  );
}
