"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useRef, useState } from "react";
import { type UseFormReturn, useForm, useWatch } from "react-hook-form";

import { SelectField } from "@/components/app/select-field";
import { toast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { CloseIcon, PlusIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api/client";
import { UPLOADABLE, prepareUpload, uploadable } from "@/lib/pages/images";
import {
  CURRENCIES,
  MAX_PHOTOS,
  type ManualProductFormValues,
  manualProductCreatedSchema,
  manualProductFormSchema,
  manualProductRequest,
  productPhotosSchema,
} from "@/lib/validators/product";

export type CreatedProduct = { id: string; handle: string };

type Picked = { key: number; file: File; preview: string };
type FieldName = Exclude<keyof ManualProductFormValues, "currency">;

/**
 * "Add a product by hand" (B15.4a, D166): for a store Lander can't read, or a product that isn't
 * online yet. What a page needs to sell it (name, price, description, photos); specs and selling
 * points go on the product page afterwards. Used on the brand's Products tab and in the wizard.
 */
export function AddProductDialog({
  brandId,
  currency,
  defaultUrl = "",
  open,
  onOpenChange,
  onCreated,
}: {
  brandId: string;
  /** The brand's usual currency (its other products'), chosen to begin with. */
  currency: string;
  /** The store link, when the dialog opens from a pull that failed. */
  defaultUrl?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (product: CreatedProduct) => void;
}) {
  const empty: ManualProductFormValues = {
    name: "",
    price: "",
    sale_price: "",
    currency,
    description: "",
    url: defaultUrl,
  };
  const form = useForm<ManualProductFormValues>({
    resolver: zodResolver(manualProductFormSchema),
    defaultValues: empty,
    mode: "onTouched",
  });
  const [picked, setPicked] = useState<Picked[]>([]);
  // While the photos upload, after the product is saved: "2 of 4".
  const [uploading, setUploading] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const nextKey = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const busy = form.formState.isSubmitting;
  const rootError = form.formState.errors.root?.message;
  const currencies = CURRENCIES.includes(
    currency as (typeof CURRENCIES)[number],
  )
    ? [...CURRENCIES]
    : [currency, ...CURRENCIES];

  const reset = () => {
    for (const item of picked) URL.revokeObjectURL(item.preview);
    setPicked([]);
    setUploading(null);
    form.reset(empty);
  };
  const close = () => {
    onOpenChange(false);
    reset();
  };

  const pick = (files: File[]) => {
    const usable = files.filter(uploadable);
    if (usable.length < files.length)
      toast.error("Photos must be PNG, JPEG or WebP.");
    const room = MAX_PHOTOS - picked.length;
    if (usable.length > room)
      toast.error(`A product can have up to ${MAX_PHOTOS} photos.`);
    const added = usable.slice(0, Math.max(room, 0)).map((file) => ({
      key: nextKey.current++,
      file,
      preview: URL.createObjectURL(file),
    }));
    setPicked((current) => [...current, ...added]);
  };
  const unpick = (key: number) =>
    setPicked((current) =>
      current.filter((item) => {
        if (item.key === key) URL.revokeObjectURL(item.preview);
        return item.key !== key;
      }),
    );

  const submit = form.handleSubmit(async (values) => {
    let created: CreatedProduct;
    try {
      created = await apiFetch(
        `/api/brands/${brandId}/products`,
        manualProductCreatedSchema,
        {
          method: "POST",
          body: JSON.stringify(manualProductRequest(values)),
        },
      );
    } catch (error) {
      form.setError("root", {
        message:
          error instanceof Error ? error.message : "Couldn't add the product.",
      });
      return;
    }
    // One at a time, so they keep the order they were chosen in (the first is the main shot).
    let failed = 0;
    for (const [n, item] of picked.entries()) {
      setUploading({ done: n, total: picked.length });
      try {
        await apiFetch(
          `/api/products/${created.id}/photos`,
          productPhotosSchema,
          {
            method: "POST",
            body: JSON.stringify({ data_url: await prepareUpload(item.file) }),
          },
        );
      } catch {
        failed += 1;
      }
    }
    if (failed > 0) {
      toast.error(
        failed === 1
          ? "Product added, but 1 photo didn't upload. Add it on the product's page."
          : `Product added, but ${failed} photos didn't upload. Add them on the product's page.`,
      );
    } else {
      toast.success("Product added");
    }
    // Closed first: the Products tab stays alive (hidden) once it navigates away, and a dialog
    // closing in a hidden page never finishes.
    close();
    onCreated(created);
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && busy) return;
        if (next) onOpenChange(true);
        else close();
      }}
    >
      <DialogContent className="flex max-h-dvh flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        <form
          onSubmit={submit}
          noValidate
          aria-label="Add a product by hand"
          className="flex min-h-0 flex-col"
        >
          <div
            inert={busy}
            className="flex min-h-0 flex-col gap-5 overflow-y-auto px-6 pt-6 pb-6"
          >
            <div className="flex flex-col gap-1 pr-6">
              <DialogTitle className="text-type-body-small font-medium text-heading-01">
                Add a product by hand
              </DialogTitle>
              <DialogDescription className="text-type-caption-1 text-heading-05">
                What a page needs to sell it. Add specs and selling points on
                the product&apos;s page afterwards.
              </DialogDescription>
            </div>
            <TextField form={form} name="name" label="Product name" />
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <TextField
                form={form}
                name="price"
                label="Price"
                inputMode="decimal"
                placeholder="24.99"
              />
              <TextField
                form={form}
                name="sale_price"
                label="Sale price"
                inputMode="decimal"
                description="Only if it's on sale."
              />
              <CurrencyField form={form} currencies={currencies} />
            </div>
            <TextField
              form={form}
              name="description"
              label="Description"
              multiline
            />
            <TextField
              form={form}
              name="url"
              label="Store link"
              type="url"
              placeholder="https://"
              description="Optional. Where the page's buttons send shoppers."
            />
            <div className="flex flex-col gap-2">
              <p className="text-type-caption-1 font-medium text-heading-02">
                Photos
              </p>
              <ul
                aria-label="Chosen photos"
                className="grid grid-cols-4 gap-2 sm:grid-cols-5"
              >
                {picked.map((item, index) => (
                  <li
                    key={item.key}
                    className="relative aspect-square overflow-hidden rounded-sm bg-foreground-01"
                  >
                    {/* A local preview (an object URL). */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.preview}
                      alt={`Photo ${index + 1}`}
                      className="size-full object-contain"
                    />
                    {index === 0 ? (
                      <span className="pointer-events-none absolute bottom-1 left-1 rounded-xsm bg-surface-primary px-1 text-type-caption-2 font-medium text-heading-02 shadow-panel">
                        Main
                      </span>
                    ) : null}
                    <button
                      type="button"
                      aria-label={`Remove photo ${index + 1}`}
                      onClick={() => unpick(item.key)}
                      className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-surface-primary text-heading-03 shadow-panel outline-none hover:text-heading-01 focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <CloseIcon aria-hidden className="size-3" />
                    </button>
                  </li>
                ))}
                {picked.length < MAX_PHOTOS ? (
                  <li>
                    <button
                      type="button"
                      onClick={() => input.current?.click()}
                      className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-sm border border-dashed border-stroke text-type-caption-2 font-medium text-heading-04 transition-colors duration-150 ease-out outline-none hover:bg-foreground-01 hover:text-heading-01 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                    >
                      <PlusIcon aria-hidden className="size-4" />
                      Add
                    </button>
                  </li>
                ) : null}
              </ul>
              <input
                ref={input}
                type="file"
                accept={UPLOADABLE.join(",")}
                multiple
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                onChange={(event) => {
                  pick([...(event.target.files ?? [])]);
                  event.target.value = "";
                }}
              />
              <p className="text-type-caption-2 text-heading-05">
                PNG, JPEG or WebP. The first is the main product shot on pages;
                reorder them on the product&apos;s page.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 px-6 py-4 divider-t-half">
            {rootError ? (
              <p
                role="alert"
                className="min-w-0 flex-1 text-type-caption-1 font-medium text-text-danger"
              >
                {rootError}
              </p>
            ) : uploading ? (
              <p
                role="status"
                className="min-w-0 flex-1 text-type-caption-1 font-medium text-heading-05"
              >
                Adding photos, {uploading.done + 1} of {uploading.total}
              </p>
            ) : (
              <span className="flex-1" />
            )}
            <Button
              type="button"
              variant="outline"
              size="compact"
              disabled={busy}
              onClick={close}
            >
              Cancel
            </Button>
            <Button type="submit" size="compact" disabled={busy}>
              {busy ? <Spinner className="size-3.5" label="Adding" /> : null}
              Add product
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TextField({
  form,
  name,
  label,
  description,
  placeholder,
  type = "text",
  inputMode,
  multiline = false,
}: {
  form: UseFormReturn<ManualProductFormValues>;
  name: FieldName;
  label: string;
  description?: string;
  placeholder?: string;
  type?: string;
  inputMode?: "decimal";
  multiline?: boolean;
}) {
  const base = useId();
  const id = `${base}-${name}`;
  const error = form.formState.errors[name]?.message;
  const hintId = error ? `${id}-error` : description ? `${id}-hint` : undefined;
  const common = {
    id,
    placeholder,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": hintId,
    ...form.register(name),
  };
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {multiline ? (
        <Textarea rows={3} className="min-h-20" {...common} />
      ) : (
        <Input type={type} inputMode={inputMode} {...common} />
      )}
      {error ? (
        <FieldError id={`${id}-error`}>{error}</FieldError>
      ) : description ? (
        <FieldDescription id={`${id}-hint`}>{description}</FieldDescription>
      ) : null}
    </Field>
  );
}

/** The app's field dropdown (42 px, as the inputs beside it), with the form's label style. */
function CurrencyField({
  form,
  currencies,
}: {
  form: UseFormReturn<ManualProductFormValues>;
  currencies: string[];
}) {
  const value = useWatch({ control: form.control, name: "currency" });
  return (
    <SelectField
      label="Currency"
      labelClassName="text-type-body-large leading-normal text-heading-01"
      className="col-span-2 sm:col-span-1"
      placeholder="Currency"
      value={value}
      options={currencies.map((code) => ({ value: code, label: code }))}
      onValueChange={(next) =>
        form.setValue("currency", next, { shouldDirty: true })
      }
    />
  );
}
