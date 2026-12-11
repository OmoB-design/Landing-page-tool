"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNowStrict } from "date-fns";
import Link from "next/link";
import { type ReactNode, useState, useTransition } from "react";
import { type UseFormReturn, useForm } from "react-hook-form";

import { SkeletonStatus } from "@/components/app/skeletons";
import { toast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api/client";
import { saveTracking } from "@/lib/brands/tracking-actions";
import { POLL_ACTIVE_MS } from "@/lib/jobs/progress";
import { useFollowedJob } from "@/lib/queries/jobs";
import { useHydrated } from "@/lib/use-hydrated";
import {
  EMPTY_TRACKING,
  type SiteState,
  type TrackingCodes,
  type TrackingFormInput,
  siteStateSchema,
  trackingFormSchema,
} from "@/lib/validators/tracking";

type FieldName = keyof TrackingFormInput;

/**
 * A brand's Tracking tab (B15.6b, D172): its pixels and custom code, and its live pages. The codes
 * go on every page of the brand on Vercel each time its site goes out, and into downloads; never
 * previews or Shopify pages. Owners and admins edit them (D160); members see them. When codes are
 * saved after the site last went out, Update live pages puts them on the live pages now.
 */
export function BrandTracking({
  brandId,
  brandName,
  defaults,
  savedAt,
  canEdit,
  site,
}: {
  brandId: string;
  brandName: string;
  defaults: TrackingFormInput;
  /** When the codes were last saved (null: never). */
  savedAt: string | null;
  canEdit: boolean;
  site: SiteState | null;
}) {
  const [saved, setSaved] = useState(savedAt);
  return (
    <div className="flex max-w-2xl flex-col gap-10">
      <TrackingForm
        brandName={brandName}
        defaults={defaults}
        canEdit={canEdit}
        onSave={async (values) => {
          const result = await saveTracking(brandId, values);
          if (result.ok) setSaved(new Date().toISOString());
          return result;
        }}
      />
      <LivePages
        brandId={brandId}
        brandName={brandName}
        savedAt={saved}
        initial={site}
      />
    </div>
  );
}

/** The tab while the brand loads: the form, empty and out of reach. */
export function BrandTrackingSkeleton() {
  return (
    <div className="flex max-w-2xl flex-col gap-10">
      <SkeletonStatus label="Loading tracking codes" />
      <TrackingForm
        loading
        brandName=""
        defaults={EMPTY_TRACKING}
        canEdit
        onSave={async () => ({})}
      />
    </div>
  );
}

function TrackingForm({
  brandName,
  defaults,
  canEdit,
  onSave,
  loading = false,
}: {
  brandName: string;
  defaults: TrackingFormInput;
  canEdit: boolean;
  onSave: (values: TrackingFormInput) => Promise<{
    ok?: true;
    error?: string;
    fieldErrors?: Partial<Record<FieldName, string[]>>;
  }>;
  loading?: boolean;
}) {
  const form = useForm<TrackingFormInput, unknown, TrackingCodes>({
    resolver: zodResolver(trackingFormSchema),
    defaultValues: defaults,
    mode: "onTouched",
  });
  const [pending, startTransition] = useTransition();
  const rootError = form.formState.errors.root?.message;
  const submit = form.handleSubmit(
    (codes) =>
      new Promise<void>((resolve) => {
        // The action checks the raw values again with the same schema.
        const values = form.getValues();
        startTransition(async () => {
          const result = await onSave(values);
          for (const [name, messages] of Object.entries(
            result.fieldErrors ?? {},
          )) {
            if (messages?.[0])
              form.setError(name as FieldName, { message: messages[0] });
          }
          if (result.error) form.setError("root", { message: result.error });
          if (result.ok) {
            // Show what was saved: trimmed, IDs in capitals, blanks empty.
            form.reset({
              meta_pixel_id: codes.meta_pixel_id ?? "",
              ga4_id: codes.ga4_id ?? "",
              gtm_id: codes.gtm_id ?? "",
              tiktok_pixel_id: codes.tiktok_pixel_id ?? "",
              head_code: codes.head_code ?? "",
            });
            toast.success("Tracking codes saved");
          }
          resolve();
        });
      }),
  );

  return (
    <form
      onSubmit={submit}
      noValidate
      inert={loading}
      aria-busy={loading || undefined}
      className="@container flex flex-col gap-6"
    >
      <fieldset disabled={!canEdit} className="flex flex-col gap-10">
        <Section
          title="Pixels"
          line={`Added to every page of ${brandName || "the brand"} on Vercel, and to downloads, each time the site goes out. Previews never carry them.`}
        >
          <div className="grid gap-4 @lg:grid-cols-2">
            <CodeField
              form={form}
              name="meta_pixel_id"
              label="Meta Pixel ID"
              placeholder="1234567890123456"
              description="In Meta Events Manager, under Data sources."
            />
            <CodeField
              form={form}
              name="tiktok_pixel_id"
              label="TikTok Pixel ID"
              placeholder="C4ABCDEFGHIJKLMNOPQR"
              description="In TikTok Ads Manager: Tools → Events."
            />
            <CodeField
              form={form}
              name="ga4_id"
              label="Google Analytics 4"
              placeholder="G-AB12CD34EF"
              description="The Measurement ID: Admin → Data streams."
            />
            <CodeField
              form={form}
              name="gtm_id"
              label="Google Tag Manager"
              placeholder="GTM-AB12CD3"
              description="If the container already sends Analytics, leave GA4 empty."
            />
          </div>
        </Section>

        <Section
          title="Custom code"
          line="Goes first in each page’s head, before the pixels: a consent tool, a site verification tag or another tracker."
        >
          <CodeField
            form={form}
            name="head_code"
            label="Code for the page’s head"
            placeholder={'<script src="https://…"></script>'}
            multiline
          />
        </Section>

        <div className="flex flex-col gap-2 rounded-md bg-foreground-01 p-3 text-type-body-small text-text-help dark:bg-foreground-02">
          <p>
            <span className="font-medium text-heading-02">
              Selling in the EU or UK?
            </span>{" "}
            Visitors there must agree before these run. Paste your consent
            tool’s code (Cookiebot or Usercentrics, for example) in Custom code:
            it loads first and can hold the pixels back.
          </p>
          <p>
            <span className="font-medium text-heading-02">
              Pages sent to Shopify
            </span>{" "}
            don’t get these. The store’s own apps (Facebook & Instagram, Google
            & YouTube) already track its pages, and adding them twice would
            count every visit twice.
          </p>
        </div>
      </fieldset>

      {rootError ? (
        <p role="alert" className="text-type-body-small text-text-danger">
          {rootError}
        </p>
      ) : null}
      {canEdit ? (
        <div>
          <Button
            type="submit"
            size="compact"
            disabled={pending}
            className="h-8.5 px-4"
          >
            {pending ? <Spinner className="size-3.5" /> : null}
            Save codes
          </Button>
        </div>
      ) : (
        <p className="text-type-body-small text-text-help">
          Only owners and admins can change these.
        </p>
      )}
    </form>
  );
}

/** The brand's pages live on Vercel, and Update live pages. */
function LivePages({
  brandId,
  brandName,
  savedAt,
  initial,
}: {
  brandId: string;
  brandName: string;
  savedAt: string | null;
  initial: SiteState | null;
}) {
  const hydrated = useHydrated();
  const queryClient = useQueryClient();
  const key = ["brand-site", brandId];
  const query = useQuery({
    queryKey: key,
    queryFn: () => apiFetch(`/api/brands/${brandId}/site`, siteStateSchema),
    initialData: initial ?? undefined,
    initialDataUpdatedAt: 0,
    staleTime: "static",
    refetchInterval: (q) => (q.state.data?.job_id ? POLL_ACTIVE_MS : false),
  });
  const site = query.data;
  const followed = useFollowedJob(site?.job_id ?? null, {
    succeeded: (job) => {
      // The same id as the app-wide job toast, so only one shows.
      toast.success("Live pages updated", { id: job.id, description: null });
      void query.refetch();
    },
    failed: () => void query.refetch(),
    cancelled: () => void query.refetch(),
  });
  const update = useMutation({
    mutationFn: () =>
      apiFetch(`/api/brands/${brandId}/site`, siteStateSchema, {
        method: "POST",
      }),
    onSuccess: (state) => queryClient.setQueryData(key, state),
    onError: (error) => toast.error(error.message),
  });

  if (!site) {
    return (
      <Section title="Live pages">
        <p className="text-type-body-small text-text-help">
          Couldn’t load the brand’s live pages. Refresh to try again.
        </p>
      </Section>
    );
  }
  const running = site.job_id !== null || update.isPending;
  const step = followed.job?.events.at(-1)?.message;
  const stale =
    savedAt !== null &&
    site.live.length > 0 &&
    (site.deployed_at === null ||
      new Date(savedAt).getTime() > new Date(site.deployed_at).getTime());
  const one = site.live.length === 1;
  const count = one ? "1 page" : `${site.live.length} pages`;
  let status: ReactNode;
  if (!site.vercel_connected)
    status = (
      <>
        Pages go live once Vercel is connected, in{" "}
        <Link
          href="/settings/connections"
          className="text-text-link hover:underline"
        >
          Settings → Connections
        </Link>
        .
      </>
    );
  else if (site.live.length === 0)
    status = `None of ${brandName}’s pages is live on Vercel yet. Each publish carries the codes.`;
  else if (running)
    status = (
      <span className="flex items-center gap-1.5">
        <Spinner className="size-3" label="Updating the live pages" />
        {step ? `${step}…` : "Starting the update…"}
      </span>
    );
  else if (stale)
    status = `Codes saved since the site last went out: the ${count} below still ${one ? "carries" : "carry"} the ones before.`;
  else if (site.last_update?.status === "failed")
    status = (
      <span className="text-text-danger">
        The last update didn’t finish
        {site.last_update.error ? `: ${site.last_update.error}` : "."}
      </span>
    );
  else
    status = `The ${count} below ${one ? "carries" : "carry"} these codes${
      hydrated && site.deployed_at
        ? ` (the site went out ${formatDistanceToNowStrict(new Date(site.deployed_at), { addSuffix: true })})`
        : ""
    }.`;

  return (
    <Section title="Live pages">
      <div className="flex items-start justify-between gap-4">
        <p className="min-w-0 text-type-body-small text-text-help">{status}</p>
        {site.live.length > 0 ? (
          <Button
            type="button"
            size="compact"
            variant={stale ? "default" : "outline"}
            disabled={running}
            onClick={() => update.mutate()}
            className="shrink-0"
          >
            Update live pages
          </Button>
        ) : null}
      </div>
      {site.live.length > 0 ? (
        <ul className="flex flex-col overflow-hidden rounded-lg edge-hairline">
          {site.live.map((page) => (
            <li
              key={page.build_id}
              className="flex items-center gap-3 px-3 py-2 text-type-body-small not-first:divider-t-half"
            >
              <Link
                href={`/pages/${page.build_id}`}
                className="w-16 shrink-0 font-medium text-heading-01 hover:underline"
              >
                {page.key}
              </Link>
              <a
                href={page.url}
                target="_blank"
                rel="noreferrer"
                className="min-w-0 truncate font-address text-type-caption-1 text-text-link hover:underline"
              >
                {page.url.replace(/^https?:\/\//, "")}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </Section>
  );
}

function Section({
  title,
  line,
  children,
}: {
  title: string;
  line?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-type-body-large leading-normal font-medium text-heading-01">
          {title}
        </h2>
        {line ? (
          <p className="text-type-body-small text-text-help">{line}</p>
        ) : null}
      </div>
      <div className="flex flex-col gap-6">{children}</div>
    </section>
  );
}

function CodeField({
  form,
  name,
  label,
  description,
  placeholder,
  multiline = false,
}: {
  form: UseFormReturn<TrackingFormInput, unknown, TrackingCodes>;
  name: FieldName;
  label: string;
  description?: string;
  placeholder?: string;
  multiline?: boolean;
}) {
  const error = form.formState.errors[name]?.message;
  const id = `tracking-${name}`;
  const hintId = error ? `${id}-error` : description ? `${id}-hint` : undefined;
  const common = {
    id,
    placeholder,
    spellCheck: false,
    autoComplete: "off",
    "aria-invalid": error ? true : undefined,
    "aria-describedby": hintId,
    // In the server HTML too, so the fields aren't blank until the form hydrates.
    defaultValue: form.formState.defaultValues?.[name] ?? "",
    ...form.register(name),
  };
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {multiline ? (
        <Textarea
          rows={6}
          className="min-h-32 font-mono text-type-caption-1"
          {...common}
        />
      ) : (
        <Input className="font-mono" {...common} />
      )}
      {error ? (
        <FieldError id={hintId}>{error}</FieldError>
      ) : description ? (
        <FieldDescription id={hintId}>{description}</FieldDescription>
      ) : null}
    </Field>
  );
}
