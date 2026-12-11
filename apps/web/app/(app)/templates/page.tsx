import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { SkeletonStatus, SkeletonViewTabs } from "@/components/app/skeletons";
import { type ViewTab, ViewTabs } from "@/components/app/view-tabs";
import { RefreshWhileAnalysing } from "@/components/features/templates/refresh-while-analysing";
import { TemplatesStart } from "@/components/features/templates/templates-start";
import {
  TemplateCard,
  TemplateCardSkeleton,
} from "@/components/features/templates/template-card";
import { Button } from "@/components/ui/button";
import { TemplatesIcon } from "@/components/ui/icons";
import { PlusFigmaIcon } from "@/components/ui/lp-icons";
import { getSessionContext } from "@/lib/auth/session";
import { getLibraryTemplates, getOrgTemplates } from "@/lib/templates/queries";

export const metadata: Metadata = { title: "Templates" };

type View = "library" | "yours";

/**
 * /templates (BUILD_SPEC §8.3; Figma: Template/Library and Template/Yours, light and dark): the
 * Pages layout, a 1100 px column 48 px under the header with the serif title and its line,
 * Library / Yours with counts on a hairline, and 32 px below, the cards four to a row, 10 px
 * apart.
 */
export default function TemplatesPage({
  searchParams,
}: PageProps<"/templates">) {
  return (
    <Suspense fallback={<TemplatesFallback />}>
      <Templates searchParams={searchParams} />
    </Suspense>
  );
}

async function Templates({
  searchParams,
}: Pick<PageProps<"/templates">, "searchParams">) {
  // Yours first (B15.5, D169): a new workspace's empty Yours offers ours or its own.
  const view: View =
    (await searchParams).view === "library" ? "library" : "yours";
  const { currentOrg } = await getSessionContext();
  const [library, yours] = await Promise.all([
    getLibraryTemplates(),
    getOrgTemplates(currentOrg.id),
  ]);
  const templates = view === "library" ? library : yours;
  const tabs: ViewTab<View>[] = [
    {
      id: "library",
      label: "Library",
      count: library.length,
      href: "/templates?view=library",
    },
    {
      id: "yours",
      label: "Yours",
      count: yours.length,
      href: "/templates",
    },
  ];
  return (
    <>
      <PageHeader
        icon={TemplatesIcon}
        title="Templates"
        actions={<CloneButton />}
      />
      <div className="mx-auto box-content flex w-full max-w-pages flex-col gap-8 px-6 py-12">
        <div className="flex flex-col gap-1">
          <TemplatesTitle />
          <div className="flex h-9 items-center divider-b-thin">
            <ViewTabs label="Template views" tabs={tabs} active={view} />
          </div>
        </div>
        {yours.some((t) => t.analysis === "running") ? (
          <RefreshWhileAnalysing />
        ) : null}
        {templates.length === 0 && view === "yours" ? (
          <TemplatesStart libraryCount={library.length} />
        ) : templates.length === 0 ? (
          <EmptyState
            art="templates"
            title="The library is empty"
            action={
              <Button asChild size="sm">
                <Link href="/templates/clone">Add your own</Link>
              </Button>
            }
          >
            No library templates are available yet. Bring a page you like
            instead, and Lander turns it into a template.
          </EmptyState>
        ) : (
          <ul
            role="list"
            className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
          >
            {templates.map((template) => (
              <li key={template.id} className="flex">
                <TemplateCard template={template} kind={view} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

/** Clone a page (B2.1): a competitor's page into Yours. */
function CloneButton() {
  return (
    <Button asChild size="compact" className="h-7.5">
      <Link href="/templates/clone">
        <PlusFigmaIcon />
        Clone a page
      </Link>
    </Button>
  );
}

function TemplatesTitle() {
  return (
    <div className="flex flex-col gap-1.5 pr-1 pb-4">
      <h1 className="font-serif text-type-title font-medium text-button-secondary-text">
        Templates
      </h1>
      <p className="text-type-body-small leading-5 font-medium text-sub-text">
        Proven page designs. Use one to make it yours; every page built from it
        is rewritten for your brand and product.
      </p>
    </div>
  );
}

/** While the templates load: the same title and tabs (counts to come), then cards in their shape. */
function TemplatesFallback() {
  return (
    <>
      <PageHeader
        icon={TemplatesIcon}
        title="Templates"
        actions={<CloneButton />}
      />
      <div className="mx-auto box-content flex w-full max-w-pages flex-col gap-8 px-6 py-12">
        <div className="flex flex-col gap-1">
          <TemplatesTitle />
          <SkeletonViewTabs labels={["Library", "Yours"]} />
        </div>
        <SkeletonStatus label="Loading templates" />
        <ul
          aria-hidden
          className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {Array.from({ length: 4 }, (_, index) => (
            <li key={index} className="flex">
              <TemplateCardSkeleton />
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
