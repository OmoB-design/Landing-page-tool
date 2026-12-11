"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { EmptyState } from "@/components/app/empty-state";
import { JobSteps } from "@/components/app/job-steps";
import { SelectField } from "@/components/app/select-field";
import { SkeletonText } from "@/components/app/skeletons";
import { toast } from "@/components/app/toaster";
import { TypeGlyph, templateTypeLabel } from "@/components/app/type-glyph";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CheckIcon, TemplatesIcon, WarningIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  AddPlusIcon,
  CheckboxCheckedFigmaIcon,
  CheckboxFigmaIcon,
  CheckboxTickedFigmaIcon,
  ImageOptionIcon,
  StyleApertureIcon,
  StyleBrushIcon,
  StyleCameraIcon,
  StyleCubeIcon,
  StyleDiagramIcon,
  StyleFigureIcon,
  StylePhoneIcon,
  StyleZoomIcon,
} from "@/components/ui/lp-icons";
import { apiFetch } from "@/lib/api/client";
import { createOffer } from "@/lib/offers/actions";
import { cn } from "@/lib/utils";
import { cloneTermsStateSchema } from "@/lib/validators/clone";
import type { Briefing } from "@/lib/validators/product";
import { chosenOffer } from "@/lib/wizard/offer";
import type { WizardData, WizardTemplate } from "@/lib/wizard/queries";
import {
  AGE_RANGES,
  type EmphasisKind,
  GENDERS,
  IMAGE_STYLES,
  type ImageStyle,
  MAX_EMPHASIS,
  MAX_EMPHASIS_CHARS,
  MAX_URL_CHARS,
  type Naming,
  type WizardState,
  competitorProblem,
} from "@/lib/wizard/state";

import { AddBrandDialog } from "@/components/features/brands/add-brand-dialog";
import { OfferDialog } from "@/components/features/offers/offer-dialog";
import { AddProductDialog } from "@/components/features/products/add-product-dialog";
import { CloneFlow } from "@/components/features/templates/clone-flow";
import { ProductPhotos } from "@/components/features/products/product-photos";

import type { useBriefing } from "./use-briefing";

type Update = (patch: Partial<WizardState>) => void;

// ── Shared ──────────────────────────────────────────────────────────────────

/**
 * An option card (Figma: Create new page, Imagery and Audience): 12 px in with 10 px corners on
 * Surface-Primary and a 1 px Surface/Stroke line, Stroke-Strong on hover, a 2 px Spot-500-Blue
 * line when chosen. Drawn as inset rings, so choosing one moves nothing.
 */
function ChoiceCard({
  type,
  name,
  value,
  checked,
  onChange,
  className,
  children,
}: {
  type: "radio" | "checkbox";
  name: string;
  value: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label
      className={cn(
        "relative flex cursor-pointer flex-col rounded-lg bg-surface-primary p-3 ring-1 ring-stroke transition-shadow duration-150 ease-out ring-inset not-has-checked:hover:ring-stroke-strong has-checked:ring-2 has-checked:ring-spot-500-blue has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-spot-500-blue/40",
        className,
      )}
    >
      <input
        type={type}
        name={name}
        value={value}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="sr-only"
      />
      {children}
    </label>
  );
}

/** The 25 px tile an option card's icon sits on, 5 px corners. */
function IconTile({
  tone,
  children,
}: {
  tone: "strong" | "soft";
  children: ReactNode;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-6.25 shrink-0 items-center justify-center rounded-icon text-icon-system",
        tone === "strong"
          ? "bg-foreground-03 dark:bg-foreground-02"
          : "bg-foreground-01",
      )}
    >
      {children}
    </span>
  );
}

// ── 1. Brand & product ──────────────────────────────────────────────────────

/**
 * Brand and Product as the Input Field's dropdown, 16 px apart. A product can be added by hand
 * here without leaving (B15.4a): the new one is chosen once the page's data has it. A product
 * without photos gets a warning, since pages would keep the template's product shot.
 */
export function ProductStep({
  data,
  state,
  update,
}: {
  data: WizardData;
  state: WizardState;
  update: Update;
}) {
  const router = useRouter();
  const [addingBrand, setAddingBrand] = useState(false);
  const [adding, setAdding] = useState(false);
  const [photos, setPhotos] = useState(false);
  // The brand or product just added, chosen when the refreshed data brings it (D171).
  const pendingBrand = useRef<string | null>(null);
  const pending = useRef<string | null>(null);
  const products = data.products.filter((p) => p.brandId === state.brand);
  const brand = data.brands.find((b) => b.id === state.brand);
  const product = products.find((p) => p.id === state.product);

  useEffect(() => {
    const id = pendingBrand.current;
    if (id && data.brands.some((b) => b.id === id)) {
      pendingBrand.current = null;
      update({ brand: id, product: null, offer: null });
    }
  }, [data.brands, update]);
  useEffect(() => {
    const id = pending.current;
    if (id && data.products.some((p) => p.id === id)) {
      pending.current = null;
      update({ product: id });
    }
  }, [data.products, update]);

  const addBrand = (
    <AddBrandDialog
      open={addingBrand}
      onOpenChange={setAddingBrand}
      onCreated={(id) => {
        pendingBrand.current = id;
        router.refresh();
      }}
    />
  );

  if (data.brands.length === 0) {
    // A first-time user (D171): the brand is added here, in a window, and chosen.
    return (
      <div className="flex flex-col rounded-lg ring-1 ring-stroke ring-inset">
        <EmptyState
          art="brands"
          size="inline"
          title="No brands yet"
          action={
            <Button size="sm" onClick={() => setAddingBrand(true)}>
              Add your first brand
            </Button>
          }
        >
          A page is written for a brand and one of its products. Paste the
          brand&apos;s website and Lander reads the rest.
        </EmptyState>
        {addBrand}
      </div>
    );
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="flex flex-col gap-1.5">
        <SelectField
          label="Brand"
          placeholder="Choose a brand"
          value={state.brand}
          options={data.brands.map((b) => ({ value: b.id, label: b.name }))}
          onValueChange={(brand) =>
            update({ brand, product: null, offer: null })
          }
        />
        <p className="text-type-caption-1 font-medium text-heading-05">
          Not in the list?{" "}
          <button
            type="button"
            onClick={() => setAddingBrand(true)}
            className={INLINE_ACTION}
          >
            Add a brand
          </button>
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <SelectField
          label="Product"
          placeholder={
            state.brand && products.length === 0
              ? "No products yet"
              : "Choose a product"
          }
          value={state.product}
          options={products.map((p) => ({ value: p.id, label: p.name }))}
          onValueChange={(product) => update({ product })}
          disabled={!state.brand || products.length === 0}
        />
        {state.brand ? (
          <p className="text-type-caption-1 font-medium text-heading-05">
            {products.length === 0 ? "No products yet. " : "Not in the list? "}
            <button
              type="button"
              onClick={() => setAdding(true)}
              className={INLINE_ACTION}
            >
              {products.length === 0 ? "Add one" : "Add a product"}
            </button>
          </p>
        ) : null}
      </div>
      {product && product.facts.images === 0 ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-item bg-highlight-yellow-50 px-3 py-2.5 sm:col-span-2"
        >
          <WarningIcon
            aria-hidden
            className="mt-px size-4 shrink-0 text-text-warning"
          />
          <p className="text-type-caption-1 font-medium text-body">
            {product.name} has no photos, so the page would show the
            template&apos;s product shot (and can&apos;t be published with it).{" "}
            <button
              type="button"
              onClick={() => setPhotos(true)}
              className="text-heading-01 underline underline-offset-2 hover:text-sub-text"
            >
              Add photos
            </button>
          </p>
        </div>
      ) : null}
      {state.brand ? (
        <OfferPick data={data} state={state} update={update} />
      ) : null}
      {addBrand}
      {state.brand ? (
        <AddProductDialog
          key={state.brand}
          brandId={state.brand}
          currency={brand?.currency ?? "USD"}
          fromStore
          open={adding}
          onOpenChange={setAdding}
          onCreated={({ id }) => {
            pending.current = id;
            router.refresh();
          }}
        />
      ) : null}
      {product ? (
        <Dialog open={photos} onOpenChange={setPhotos}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Photos of {product.name}</DialogTitle>
              <DialogDescription>
                The first is the main product shot on the page.
              </DialogDescription>
            </DialogHeader>
            <DialogBody>
              <ProductPhotos
                key={product.id}
                productId={product.id}
                photos={[]}
                onChange={() => router.refresh()}
              />
            </DialogBody>
            <DialogFooter>
              <Button type="button" size="sm" onClick={() => setPhotos(false)}>
                Done
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}

/**
 * The offer the page sells (B7.2b, D146), beside Brand and Product: the brand's default chosen,
 * its other offers and No offer. A new offer is added here, in New offer's window, and chosen
 * (D171); editing them stays on the brand's Offers tab.
 */
function OfferPick({
  data,
  state,
  update,
}: {
  data: WizardData;
  state: WizardState;
  update: Update;
}) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  // The offer just saved, chosen when the refreshed data brings it.
  const pending = useRef<string | null>(null);
  const offers = data.offers.filter((o) => o.brandId === state.brand);
  const chosen = chosenOffer(data, state);
  const brand = data.brands.find((b) => b.id === state.brand);

  useEffect(() => {
    const id = pending.current;
    if (id && data.offers.some((o) => o.id === id)) {
      pending.current = null;
      update({ offer: id });
    }
  }, [data.offers, update]);

  return (
    <div className="flex flex-col gap-1.5 sm:col-span-2">
      <SelectField
        label="Offer"
        placeholder="No offer"
        value={chosen?.id ?? "none"}
        options={[
          ...offers.map((o) => ({
            value: o.id,
            label: `${o.name} · ${o.label}`,
          })),
          { value: "none", label: "No offer" },
        ]}
        onValueChange={(offer) => update({ offer })}
      />
      <p className="text-type-caption-1 font-medium text-heading-05">
        {offers.length === 0
          ? "This brand has no offers yet. "
          : "The deal the page sells. "}
        <button
          type="button"
          onClick={() => setAdding(true)}
          className={INLINE_ACTION}
        >
          {offers.length === 0 ? "Add one" : "Add an offer"}
        </button>
      </p>
      {state.brand ? (
        <OfferDialog
          open={adding}
          onOpenChange={setAdding}
          initial={null}
          editing={false}
          currency={brand?.currency ?? "USD"}
          onSave={async (values) => {
            const result = await createOffer(state.brand!, values);
            if (result.ok && result.id) {
              pending.current = result.id;
              setAdding(false);
              toast.success(`${values.name} added`);
              router.refresh();
            }
            return result;
          }}
        />
      ) : null}
    </div>
  );
}

/** A link-styled button in a step's helper line: opens a window, never leaves the wizard. */
const INLINE_ACTION =
  "rounded-xsm text-heading-01 underline underline-offset-2 outline-none hover:text-sub-text focus-visible:ring-2 focus-visible:ring-ring";

// ── 2. Template ─────────────────────────────────────────────────────────────

type Group = WizardTemplate["group"];

/**
 * Whether the workspace can add its own templates (D171). The wizard asks on opening, so the
 * template step knows before it shows.
 */
export function useCloneTerms() {
  return useQuery({
    queryKey: ["clone-terms"],
    queryFn: () => apiFetch("/api/clone-terms", cloneTermsStateSchema),
    staleTime: 60_000,
  });
}

/**
 * Library / Yours as underline tabs on a 0.7 px line (13 px medium, Heading-01 when current,
 * Heading-04 otherwise (Heading-05 in dark), the 2 px Tab-Indicator under the current one sliding
 * across), then the 270 px cards 10 px apart, centred under the tabs (owner).
 */
export function TemplateStep({
  data,
  state,
  update,
  workspace = "this workspace",
}: {
  data: WizardData;
  state: WizardState;
  update: Update;
  /** For the clone terms, when a template of your own is added here. */
  workspace?: string;
}) {
  const router = useRouter();
  const chosenGroup = data.templates.find(
    (t) => t.id === state.template,
  )?.group;
  const [group, setGroup] = useState<Group>(chosenGroup ?? "Library");
  // "Add your own" (D171): the clone flow in a window, when cloning is on for the workspace.
  const terms = useCloneTerms();
  const canClone = terms.data?.clone_enabled === true;
  const [cloning, setCloning] = useState(false);
  // The clone just made, chosen once it can be built from (analysed and reviewed). It stays
  // awaited if the window is closed, so a review finished in another tab still lands here.
  const [waiting, setWaiting] = useState<string | null>(null);
  const arrived =
    waiting !== null && data.templates.some((t) => t.id === waiting);
  const [shown, setShown] = useState<string | null>(null);
  if (arrived && shown !== waiting) {
    setShown(waiting);
    setGroup("Yours");
    setCloning(false);
  }
  const chose = useRef<string | null>(null);
  useEffect(() => {
    if (!arrived || !waiting || chose.current === waiting) return;
    chose.current = waiting;
    update(
      state.batch
        ? { templates: [...state.templates, waiting] }
        : { template: waiting },
    );
  }, [arrived, waiting, state.batch, state.templates, update]);
  // Its review happens in another tab: look again on coming back.
  useEffect(() => {
    if (!waiting || arrived) return;
    const look = () => router.refresh();
    window.addEventListener("focus", look);
    return () => window.removeEventListener("focus", look);
  }, [waiting, arrived, router]);
  const templates = data.templates.filter((t) => t.group === group);
  const all = data.templates.map((t) => t.id);
  const toggle = (id: string, on: boolean) =>
    update({
      // Kept in the gallery's order, whatever order they're ticked in.
      templates: all.filter((t) =>
        t === id ? on : state.templates.includes(t),
      ),
    });
  const addOwn = canClone ? (
    <Button
      size="sm"
      variant={group === "Yours" ? "outline" : "default"}
      onClick={() => setCloning(true)}
    >
      Add your own
    </Button>
  ) : null;
  return (
    <div className="flex flex-col gap-5">
      {/* Nothing to build with every template of (D171): no switch. */}
      {all.length > 0 ? (
        <BatchSwitch
          on={state.batch}
          ticked={state.templates.length}
          total={all.length}
          onChange={(on) =>
            update(on ? { batch: true, templates: all } : { batch: false })
          }
          onAll={(on) => update({ templates: on ? all : [] })}
        />
      ) : null}
      {/* Figma: the cards start 34 px under the tabs' line. */}
      <div className="flex flex-col gap-8.5">
        <GroupTabs active={group} onChange={setGroup} />
        {templates.length === 0 ? (
          group === "Yours" ? (
            <EmptyState
              art="templates"
              size="inline"
              title="No templates of your own yet"
              action={
                <>
                  {data.templates.some((t) => t.group === "Library") ? (
                    <Button size="sm" onClick={() => setGroup("Library")}>
                      See our templates
                    </Button>
                  ) : null}
                  {addOwn}
                </>
              }
            >
              {canClone
                ? "Use one of ours, or add a landing page you rate: Lander copies it into your templates."
                : "Use one of ours: every page is rewritten for your brand and product."}
            </EmptyState>
          ) : (
            <EmptyState
              art="templates"
              size="inline"
              title="No library templates yet"
              action={addOwn}
            >
              {canClone
                ? "Add a landing page you rate, and build from it."
                : "Our templates aren’t available right now. Try again later."}
            </EmptyState>
          )
        ) : (
          <div
            role={state.batch ? "group" : "radiogroup"}
            aria-label={`${group} templates`}
            className="flex flex-wrap justify-center gap-2.5"
          >
            {templates.map((template) => (
              <TemplatePick
                key={template.id}
                template={template}
                many={state.batch}
                checked={
                  state.batch
                    ? state.templates.includes(template.id)
                    : state.template === template.id
                }
                onChoose={(on) =>
                  state.batch
                    ? toggle(template.id, on)
                    : update({ template: template.id })
                }
              />
            ))}
          </div>
        )}
        {group === "Yours" && templates.length > 0 && canClone ? (
          <p className="-mt-4 text-center text-type-caption-1 font-medium text-heading-05">
            Not here?{" "}
            <button
              type="button"
              onClick={() => setCloning(true)}
              className={INLINE_ACTION}
            >
              Add your own
            </button>
          </p>
        ) : null}
      </div>
      {terms.data && canClone ? (
        <Dialog open={cloning} onOpenChange={setCloning}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Add your own template</DialogTitle>
              <DialogDescription>
                Copy a landing page you rate into your templates, without its
                trackers. Pages built from it are rewritten for your brand.
              </DialogDescription>
            </DialogHeader>
            <DialogBody>
              <CloneFlow
                bare
                initialTerms={terms.data}
                workspace={workspace}
                onCloned={(id) => setWaiting(id)}
                onAnalysed={() => router.refresh()}
              />
            </DialogBody>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}

/**
 * "Build with every template" (B3.5, D115; no Figma frame yet, drawn as the step's option cards):
 * a 12 px card on Surface-Primary with its 1 px line, the title in 13 px medium over a Caption-1
 * hint, and the Switch on the right. On, every card becomes a tick box, all ticked, and the hint
 * counts them with Tick all or Untick all; the later steps apply to every page.
 */
function BatchSwitch({
  on,
  ticked,
  total,
  onChange,
  onAll,
}: {
  on: boolean;
  ticked: number;
  total: number;
  onChange: (on: boolean) => void;
  onAll: (on: boolean) => void;
}) {
  // Two build at a time, each a few minutes (BUILD_SPEC §6.1's org limit).
  const minutes = Math.max(3, Math.ceil(ticked / 2) * 4);
  return (
    <div className="flex items-center gap-3 rounded-lg bg-surface-primary p-3 ring-1 ring-stroke ring-inset">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <label
          htmlFor="batch-switch"
          className="cursor-pointer text-type-body-small font-medium text-heading-01"
        >
          Build with every template
        </label>
        <p className="text-type-caption-1 text-sub-text">
          {on ? (
            <>
              {ticked} of {total} ticked
              {ticked > 0
                ? ` · they build two at a time, about ${minutes} minutes`
                : ""}
              {" · "}
              <button
                type="button"
                onClick={() => onAll(ticked < total)}
                className="rounded-xsm font-medium text-heading-02 underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              >
                {ticked < total ? "Tick all" : "Untick all"}
              </button>
            </>
          ) : (
            "A page from each template for this product, all at once, with the same choices."
          )}
        </p>
      </div>
      <Switch id="batch-switch" checked={on} onCheckedChange={onChange} />
    </div>
  );
}

const GROUPS: Group[] = ["Library", "Yours"];

function GroupTabs({
  active,
  onChange,
}: {
  active: Group;
  onChange: (group: Group) => void;
}) {
  const tabs = useRef<Partial<Record<Group, HTMLButtonElement>>>({});
  const [line, setLine] = useState<{ x: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const tab = tabs.current[active];
    if (!tab) return;
    const measure = () =>
      setLine({ x: tab.offsetLeft, width: tab.offsetWidth });
    measure();
  }, [active]);
  return (
    <div
      role="tablist"
      aria-label="Templates"
      className="relative flex h-9 items-center gap-8 divider-b-thin"
    >
      {GROUPS.map((group) => {
        const current = group === active;
        return (
          <button
            key={group}
            ref={(element) => {
              if (element) tabs.current[group] = element;
            }}
            type="button"
            role="tab"
            aria-selected={current}
            onClick={() => onChange(group)}
            className={cn(
              "relative flex h-full items-center text-type-body-small font-medium transition-colors duration-150 ease-out outline-none focus-visible:ring-2 focus-visible:ring-ring",
              current
                ? "text-heading-01"
                : "text-heading-04 hover:text-heading-01 dark:text-heading-05",
            )}
          >
            {group}
            {current && line === null ? (
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-tab-indicator" />
            ) : null}
          </button>
        );
      })}
      {line ? (
        <span
          aria-hidden
          className="absolute bottom-0 left-0 h-0.5 bg-tab-indicator transition-slide motion-reduce:transition-none"
          // Under the current tab (measured).
          style={{ translate: `${line.x}px 0`, width: line.width }}
        />
      ) : null}
    </div>
  );
}

/**
 * A template card (Figma: Create new page card, Default and Selected): 270 px with 18 px corners
 * and the frame edge; the 220 px picture well on Foreground-01 with its 1 px line and 14 px bottom
 * corners, the page's screenshot 16 px in; then 10 px in, the name in 13 px medium and the type
 * and section count in 11 px Heading-04. Chosen, a 2 px Spot-500-Blue line draws over it.
 */
function TemplatePick({
  template,
  checked,
  many = false,
  onChoose,
}: {
  template: WizardTemplate;
  checked: boolean;
  /** A batch's tick box rather than the one choice (B3.5). */
  many?: boolean;
  onChoose: (on: boolean) => void;
}) {
  return (
    <label className="group/card frame-stroke relative flex w-67.5 cursor-pointer flex-col overflow-hidden rounded-card bg-surface-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-spot-500-blue/40">
      <input
        type={many ? "checkbox" : "radio"}
        name={many ? `template-${template.id}` : "template"}
        value={template.id}
        checked={checked}
        onChange={(event) => onChoose(event.target.checked)}
        className="sr-only"
      />
      {many ? (
        // A batch's tick, top right over the picture.
        <span
          aria-hidden
          className="absolute top-2.5 right-2.5 z-10 flex size-4.5 items-center justify-center rounded-full bg-surface-primary text-surface-primary shadow-light ring-1 ring-stroke transition-colors duration-150 ease-out group-has-checked/card:bg-spot-500-blue group-has-checked/card:ring-spot-500-blue"
        >
          <CheckIcon className="size-3" />
        </span>
      ) : null}
      <span className="flex h-55 shrink-0 overflow-hidden rounded-b-well border-b border-stroke bg-foreground-01 p-4">
        <span className="relative flex-1 overflow-hidden template-shot">
          <TemplatesIcon
            aria-hidden
            className="absolute inset-0 m-auto size-6 text-caption-1"
          />
          {/* Thumbnails come from private storage through an authenticated route. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/thumbs/template/${template.id}`}
            alt=""
            loading="lazy"
            className="relative size-full object-cover object-top"
          />
        </span>
      </span>
      <span className="flex flex-col gap-1.5 px-2.5 pt-2.5 pb-3">
        <span className="truncate text-type-body-small font-medium text-heading-01">
          {template.name}
        </span>
        <span className="flex items-center gap-1.5 text-type-caption-2 text-heading-04">
          <TypeGlyph type={template.type} size="card" />
          <span className="flex items-center gap-1">
            {templateTypeLabel(template.type)}
            <span aria-hidden className="size-0.75 rounded-full bg-meta-dot" />
            {template.sections}{" "}
            {template.sections === 1 ? "section" : "sections"}
          </span>
        </span>
      </span>
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-card opacity-0 ring-2 ring-spot-500-blue transition-opacity duration-150 ease-out ring-inset group-has-checked/card:opacity-100"
      />
    </label>
  );
}

// ── 2b. Competitors (Top 5 ranking only, B2.4a) ─────────────────────────────

const NAMINGS: { value: Naming; title: string; hint: string }[] = [
  {
    value: "neutral",
    title: "Neutral labels",
    hint: "Brand B to Brand E with a plain silhouette. Their names are taken out of quoted claims and reviews.",
  },
  {
    value: "real",
    title: "Real names",
    hint: "Their product names and photos, as their pages show them. Naming rivals carries more legal risk.",
  },
];

/**
 * Four competitor product pages, ranked #2 to #5 below the brand's product, then how the page
 * names them. No Figma frame yet: each row is a 25 px rank tile (the option cards' Foreground-01
 * tile) beside the Input Field (34 px, as Emphasis's own line), its problem under it in 11 px
 * Text-Danger once there is something to check; then two option cards as Imagery's.
 */
export function CompetitorsStep({
  state,
  update,
}: {
  state: WizardState;
  update: Update;
}) {
  const setUrl = (index: number, value: string) =>
    update({
      competitors: state.competitors.map((url, i) =>
        i === index ? value.slice(0, MAX_URL_CHARS) : url,
      ),
    });
  return (
    <div className="flex flex-col gap-8">
      <fieldset className="flex flex-col gap-3">
        <legend className="flex flex-col gap-1 pb-3">
          <span className="text-type-body-small font-medium text-heading-01">
            Ranked below yours
          </span>
          <span className="text-type-caption-2 font-medium text-heading-05">
            Paste each competitor’s product page, in the order to rank them.
          </span>
        </legend>
        {state.competitors.map((url, index) => {
          const rank = index + 2;
          const problem = url.trim()
            ? competitorProblem(state.competitors, index)
            : null;
          const id = `competitor-${rank}`;
          return (
            <div key={rank} className="flex flex-col gap-1">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden
                  className="flex size-6.25 shrink-0 items-center justify-center rounded-icon bg-foreground-01 text-type-caption-1 font-medium text-heading-02 tabular-nums"
                >
                  #{rank}
                </span>
                <Input
                  id={id}
                  type="url"
                  inputMode="url"
                  aria-label={`Competitor at rank ${rank}: product page`}
                  aria-invalid={problem ? true : undefined}
                  aria-describedby={problem ? `${id}-problem` : undefined}
                  placeholder="https://competitor.com/products/name"
                  value={url}
                  onChange={(event) => setUrl(index, event.target.value)}
                  className="h-8.5 rounded-md py-2"
                />
              </div>
              {problem ? (
                <p
                  id={`${id}-problem`}
                  className="pl-8.75 text-type-caption-2 font-medium text-text-danger"
                >
                  {problem}
                </p>
              ) : null}
            </div>
          );
        })}
      </fieldset>
      <section aria-labelledby="naming" className="flex flex-col gap-2.5">
        <div className="flex flex-col gap-1">
          <h3
            id="naming"
            className="text-type-body-small font-medium text-heading-01"
          >
            How the page names them
          </h3>
          <p className="text-type-caption-2 font-medium text-heading-05">
            Prices, ratings and claims always come from their own pages.
          </p>
        </div>
        <div
          role="radiogroup"
          aria-labelledby="naming"
          className="flex gap-2.5"
        >
          {NAMINGS.map((naming) => (
            <ChoiceCard
              key={naming.value}
              type="radio"
              name="naming"
              value={naming.value}
              checked={state.naming === naming.value}
              onChange={() => update({ naming: naming.value })}
              className="flex-1 gap-1"
            >
              <span className="text-type-body-small font-medium text-heading-01">
                {naming.title}
              </span>
              <span className="text-type-caption-2 font-medium text-heading-05">
                {naming.hint}
              </span>
            </ChoiceCard>
          ))}
        </div>
      </section>
    </div>
  );
}

// ── 3. Imagery ──────────────────────────────────────────────────────────────

/** The style cards' titles (shorter than the labels the dossier and review use) and icons. */
const STYLE_CARDS: Record<ImageStyle, { title: string; icon: ReactNode }> = {
  editorial: {
    title: "Editorial",
    icon: <StyleCameraIcon className="size-3.5" />,
  },
  ugc: { title: "UGC", icon: <StylePhoneIcon /> },
  studio: { title: "Studio", icon: <StyleApertureIcon /> },
  macro: { title: "Macro close-up", icon: <StyleZoomIcon /> },
  illustration: { title: "Editorial illustration", icon: <StyleBrushIcon /> },
  anatomical: { title: "Anatomical explainer", icon: <StyleFigureIcon /> },
  diagram: { title: "Instructional diagram", icon: <StyleDiagramIcon /> },
  render: { title: "3D render", icon: <StyleCubeIcon /> },
};

const IMAGE_MODES = [
  {
    value: true,
    title: "Generate images",
    // AI pictures are placeholders until B11.5 (D169): say so where the choice is made.
    hint: "New scenes and people for the page. For now they’re grey placeholders, and the page can’t be published until you replace them.",
  },
  {
    value: false,
    title: "Product photos only",
    hint: "Use your product photos wherever the page has an image.",
  },
] as const;

/**
 * Generate images or product photos only (two cards, 10 px apart, the icon on a Foreground-03
 * tile, 13 px medium title, 11 px Heading-05 line), then the styles: "Image styles · pick any" in
 * 13 px medium with an 11 px line, and three cards to a row (Foreground-01 tile, 12 px title,
 * 10 px line).
 */
export function ImageryStep({
  state,
  update,
}: {
  state: WizardState;
  update: Update;
}) {
  return (
    <div className="flex flex-col gap-6">
      <div role="radiogroup" aria-label="Images" className="flex gap-2.5">
        {IMAGE_MODES.map((mode) => (
          <ChoiceCard
            key={mode.title}
            type="radio"
            name="ai"
            value={String(mode.value)}
            checked={state.ai === mode.value}
            onChange={() => update({ ai: mode.value })}
            className="flex-1 gap-1"
          >
            <IconTile tone="strong">
              <ImageOptionIcon />
            </IconTile>
            <span className="text-type-body-small font-medium text-heading-01">
              {mode.title}
            </span>
            <span className="text-type-caption-2 font-medium text-heading-05">
              {mode.hint}
            </span>
          </ChoiceCard>
        ))}
      </div>
      {state.ai ? (
        <section
          aria-labelledby="image-styles"
          className="flex flex-col gap-2.5"
        >
          <div className="flex flex-col gap-1">
            <h3
              id="image-styles"
              className="flex items-center gap-1.5 text-type-body-small font-medium text-heading-01"
            >
              Image styles
              <span aria-hidden className="size-1 rounded-full bg-meta-dot" />
              pick any
            </h3>
            <p className="text-type-caption-2 font-medium text-heading-05">
              Buddy picks the best style for each image and favours yours.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {IMAGE_STYLES.map((style) => {
              const card = STYLE_CARDS[style.id];
              return (
                <ChoiceCard
                  key={style.id}
                  type="checkbox"
                  name="style"
                  value={style.id}
                  checked={state.styles.includes(style.id)}
                  onChange={(on) =>
                    update({
                      styles: on
                        ? [...state.styles, style.id]
                        : state.styles.filter((s) => s !== style.id),
                    })
                  }
                  className="gap-1"
                >
                  <IconTile tone="soft">{card.icon}</IconTile>
                  <span className="text-type-caption-1 font-medium text-heading-01">
                    {card.title}
                  </span>
                  <span className="text-type-caption-3 font-medium text-heading-05">
                    {style.hint}
                  </span>
                </ChoiceCard>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}

// ── Briefing status (Audience and Emphasis) ─────────────────────────────────

const BRIEFING_STEPS = [
  { id: "read", label: "Read the product" },
  { id: "write", label: "Write the briefing" },
];

function BriefingWait({
  briefing,
}: {
  briefing: ReturnType<typeof useBriefing>;
}) {
  // Loading a stored briefing: its audiences and options show as skeletons where they go.
  if (briefing.status === "loading") return null;
  if (briefing.status === "failed")
    return (
      <div role="alert" className="flex flex-col items-start gap-2">
        <p className="text-type-caption-1 font-medium text-text-danger">
          {briefing.error ?? "Couldn't write the briefing."}
        </p>
        <Button
          variant="outline"
          size="compact"
          onClick={briefing.retry}
          className="h-6.5 border-stroke-strong px-2.5 text-heading-01 shadow-panel hover:bg-foreground-01"
        >
          Try again
        </Button>
      </div>
    );
  return (
    <div className="flex flex-col gap-3">
      <p className="text-type-caption-1 font-medium text-heading-05">
        Writing this product’s briefing (about 15 seconds, once per product).
        You can continue with Buddy’s pick in the meantime.
      </p>
      {briefing.job ? (
        <JobSteps
          title="Writing the briefing"
          steps={BRIEFING_STEPS}
          job={briefing.job}
          className="w-75 [&_.ui-progress]:pb-6.5"
        />
      ) : null}
    </div>
  );
}

// ── 4. Audience ─────────────────────────────────────────────────────────────

/**
 * Let Buddy pick and the briefing's audiences, two to a row 10 px apart (13 px medium title,
 * 11 px Heading-05 line), then Gender and Age as dropdowns.
 */
export function AudienceStep({
  state,
  update,
  briefing,
}: {
  state: WizardState;
  update: Update;
  briefing: ReturnType<typeof useBriefing>;
}) {
  const audiences = briefing.briefing?.audiences ?? [];
  // An audience saved in the URL that the current briefing no longer has still shows.
  const saved =
    state.audience && !audiences.some((a) => a.name === state.audience)
      ? [{ name: state.audience, description: "From your earlier choice." }]
      : [];
  return (
    <div className="flex flex-col gap-6">
      <div
        role="radiogroup"
        aria-label="Audience"
        className="grid gap-2.5 sm:grid-cols-2"
      >
        <ChoiceCard
          type="radio"
          name="audience"
          value=""
          checked={state.audience === null}
          onChange={() => update({ audience: null })}
          className="gap-1"
        >
          <IconTile tone="strong">
            <ImageOptionIcon />
          </IconTile>
          <span className="text-type-body-small font-medium text-heading-01">
            Let Buddy pick
          </span>
          <span className="text-type-caption-2 font-medium text-heading-05">
            Writes for the brand’s usual audience.
          </span>
        </ChoiceCard>
        {[...audiences, ...saved].map((a) => (
          <ChoiceCard
            key={a.name}
            type="radio"
            name="audience"
            value={a.name}
            checked={state.audience === a.name}
            onChange={() => update({ audience: a.name })}
            className="gap-1"
          >
            <span className="text-type-body-small font-medium text-heading-01">
              {a.name}
            </span>
            <span className="text-type-caption-2 font-medium text-heading-05">
              {a.description}
            </span>
          </ChoiceCard>
        ))}
        {briefing.status === "loading"
          ? [168, 140, 188].map((width) => (
              <div
                key={width}
                aria-hidden
                className="flex flex-col gap-1 rounded-lg p-3 ring-1 ring-stroke ring-inset"
              >
                <SkeletonText className="text-type-body-small" width={width} />
                <SkeletonText className="text-type-caption-2" width="100%" />
                <SkeletonText className="text-type-caption-2" width="70%" />
              </div>
            ))
          : null}
      </div>
      {briefing.status !== "ready" ? (
        <BriefingWait briefing={briefing} />
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Gender (optional)"
          placeholder="Anyone"
          value={state.gender}
          options={GENDERS.map((g) => ({ value: g.id, label: g.label }))}
          onValueChange={(gender) =>
            update({ gender: gender as WizardState["gender"] })
          }
        />
        <SelectField
          label="Age (optional)"
          placeholder="Any age"
          value={state.age ?? "any"}
          options={[
            { value: "any", label: "Any age" },
            ...AGE_RANGES.map((age) => ({
              value: age,
              label: age.replace("-", "–"),
            })),
          ]}
          onValueChange={(age) => update({ age: age === "any" ? null : age })}
        />
      </div>
    </div>
  );
}

// ── 5. Emphasis ─────────────────────────────────────────────────────────────

const EMPHASIS_GROUPS: { kind: EmphasisKind; title: string; hint: string }[] = [
  { kind: "benefits", title: "Benefits", hint: "What the page leads with." },
  { kind: "features", title: "Features", hint: "Facts the page should show." },
  {
    kind: "objections",
    title: "Objections",
    hint: "Doubts the page should answer.",
  },
];

/** Benefits, Features and Objections, 32 px apart, 16 px down. */
export function EmphasisStep({
  state,
  update,
  briefing,
}: {
  state: WizardState;
  update: Update;
  briefing: ReturnType<typeof useBriefing>;
}) {
  return (
    <div className="flex flex-col gap-8 pt-4">
      {briefing.status !== "ready" ? (
        <BriefingWait briefing={briefing} />
      ) : null}
      {EMPHASIS_GROUPS.map((group) => (
        <EmphasisGroup
          key={group.kind}
          {...group}
          options={briefing.briefing?.[group.kind] ?? []}
          loading={briefing.status === "loading"}
          chosen={state[group.kind]}
          onChange={(values) => update({ [group.kind]: values })}
        />
      ))}
    </div>
  );
}

/**
 * One emphasis list (Figma: Emphasis selector, Default and Selected): the title in 13 px medium
 * Heading-03 with "n of 3 · what it's for" in 12 px Heading-04 opposite, then the options 12 px
 * apart: a 14 px checkbox 6 px from the line in 12 px medium (Heading-06; chosen, Heading-02 on
 * Foreground-02 with a 1 px Spot-500-Blue line, Overlay with 0.7 px in dark), then your own line
 * and Add, both 34 px as drawn.
 */
function EmphasisGroup({
  kind,
  title,
  hint,
  options,
  loading,
  chosen,
  onChange,
}: {
  kind: EmphasisKind;
  title: string;
  hint: string;
  options: Briefing[EmphasisKind];
  /** The stored briefing is still loading: its options show as skeleton rows. */
  loading: boolean;
  chosen: string[];
  onChange: (values: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const full = chosen.length >= MAX_EMPHASIS;
  const own = chosen.filter((value) => !options.includes(value));
  const noun = title.toLowerCase().replace(/s$/, "");
  const add = () => {
    const value = draft.trim().replace(/\s+/g, " ");
    if (!value || full || chosen.includes(value)) return;
    onChange([...chosen, value]);
    setDraft("");
  };
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="flex w-full items-baseline justify-between gap-3 pb-3">
        <span className="text-type-body-small font-medium text-heading-03">
          {title}
        </span>
        <span className="text-type-caption-1 text-heading-04 tabular-nums">
          {chosen.length} of {MAX_EMPHASIS} · {hint}
        </span>
      </legend>
      <div className="flex flex-col gap-3">
        {loading
          ? ["82%", "64%", "74%"].map((width) => (
              <div
                key={width}
                aria-hidden
                className="flex items-center gap-1.5"
              >
                <CheckboxFigmaIcon className="shrink-0 text-icon-system" />
                <span className="flex-1 px-1.5 py-1.5">
                  <SkeletonText className="text-type-caption-1" width={width} />
                </span>
              </div>
            ))
          : null}
        {[...options, ...own].map((option) => {
          const checked = chosen.includes(option);
          const disabled = !checked && full;
          return (
            <label
              key={option}
              className={cn(
                "group/option flex items-center gap-1.5",
                disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
              )}
            >
              <input
                type="checkbox"
                name={kind}
                value={option}
                checked={checked}
                disabled={disabled}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? [...chosen, option]
                      : chosen.filter((v) => v !== option),
                  )
                }
                className="peer sr-only"
              />
              <span
                aria-hidden
                className="relative size-3.5 shrink-0 rounded-xsm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-spot-500-blue/40"
              >
                <CheckboxFigmaIcon
                  className={cn(
                    "absolute inset-0 text-icon-system transition-opacity duration-150 ease-out",
                    checked && "opacity-0",
                  )}
                />
                {/* Checked: filled Button-Primary in light, an outlined tick in dark (the frames). */}
                <CheckboxCheckedFigmaIcon
                  className={cn(
                    "absolute inset-0 transition-opacity duration-150 ease-out dark:hidden",
                    !checked && "opacity-0",
                  )}
                />
                <CheckboxTickedFigmaIcon
                  className={cn(
                    "absolute inset-0 hidden text-icon-nav-active transition-opacity duration-150 ease-out dark:block",
                    !checked && "opacity-0",
                  )}
                />
              </span>
              <span
                className={cn(
                  "flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1.5 text-type-caption-1 font-medium transition duration-150 ease-out",
                  checked
                    ? "bg-foreground-02 text-heading-02 ring-1 ring-spot-500-blue ring-inset dark:bg-overlay dark:ring-thin"
                    : "text-heading-06",
                  !checked &&
                    !disabled &&
                    "group-hover/option:bg-foreground-01",
                )}
              >
                <span className="min-w-0 flex-1">{option}</span>
                {own.includes(option) ? (
                  <span className="shrink-0 text-caption-1">Yours</span>
                ) : null}
              </span>
            </label>
          );
        })}
      </div>
      <div className="flex gap-2.5 pt-4">
        <Input
          aria-label={`Add your own ${noun}`}
          placeholder={`Add your own ${noun}`}
          value={draft}
          maxLength={MAX_EMPHASIS_CHARS}
          disabled={full}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
          className="h-8.5 rounded-md py-2"
        />
        <Button
          variant="outline"
          size="compact"
          disabled={full || !draft.trim()}
          onClick={add}
          className="h-8.5 shrink-0 gap-1.5 border-stroke px-4 text-heading-01 shadow-panel hover:bg-foreground-01 dark:border-stroke-strong"
        >
          <AddPlusIcon className="text-icon-nav-active" />
          Add
        </Button>
      </div>
    </fieldset>
  );
}
