import Link from "next/link";

import { BrandMark } from "@/components/app/brand-mark";
import { EmptyState } from "@/components/app/empty-state";
import { GroupedList, ListTray } from "@/components/app/grouped-list";
import { LIST_ROW } from "@/components/app/list-classes";
import { RelativeTime } from "@/components/app/row-meta";
import { RowMenu } from "@/components/app/row-menu";
import {
  SkeletonMark,
  SkeletonRow,
  SkeletonTray,
  SkeletonText,
} from "@/components/app/skeletons";
import { Button } from "@/components/ui/button";
import { PlusFigmaIcon } from "@/components/ui/lp-icons";
import type { BrandSummary } from "@/lib/brands/queries";
import { cn } from "@/lib/utils";

import { money } from "./budget-meter";

/**
 * The org's brands (Figma Brands Details: Brands/List; in a tray since 8 Dec 2026): 40 px rows
 * 2 px apart, a hairline between them, Foreground-02 on hover. The 20 px mark and the key prefix (12 px medium) sit in a
 * fixed column, so names (13 px medium) line up; on the right the website, product count and
 * last change in 12 px Sub-Text, then the ⋯ menu, shown on hover or focus.
 */
export function BrandsList({ brands }: { brands: BrandSummary[] }) {
  if (brands.length === 0) return <NoBrands />;
  return (
    <GroupedList label="Brands">
      <ListTray>
        {brands.map((brand) => (
          <BrandRow key={brand.id} brand={brand} />
        ))}
      </ListTray>
    </GroupedList>
  );
}

function BrandRow({ brand }: { brand: BrandSummary }) {
  const href = `/brands/${brand.id}`;
  return (
    <li data-row="" className={LIST_ROW}>
      <Link
        href={href}
        data-list-nav=""
        className="flex h-full min-w-0 flex-1 items-center gap-3 rounded-item pl-4 -outline-offset-2"
      >
        <span className="flex w-24.25 shrink-0 items-center gap-2.5">
          <BrandMark
            name={brand.name}
            emoji={brand.emoji}
            color={brand.primary}
            size="list"
          />
          <span className="text-type-caption-1 font-medium text-heading-01 tabular-nums">
            {brand.prefix}
          </span>
        </span>
        <span className="min-w-0 flex-1 truncate text-type-body-small font-medium text-heading-01">
          {brand.name}
        </span>
        <span className="hidden shrink-0 items-center gap-3 text-type-caption-1 text-sub-text md:flex">
          {brand.url ? <span>{new URL(brand.url).hostname}</span> : null}
          <span className="tabular-nums">
            {brand.productCount}{" "}
            {brand.productCount === 1 ? "product" : "products"}
          </span>
          {brand.budgetUsd !== null || brand.spentUsd > 0 ? (
            <span
              className={cn(
                "tabular-nums",
                brand.budgetUsd !== null &&
                  brand.spentUsd >= brand.budgetUsd &&
                  "text-text-danger",
              )}
              title="AI spend this month"
            >
              {brand.budgetUsd !== null
                ? `${money(brand.spentUsd)} of ${money(brand.budgetUsd)}`
                : money(brand.spentUsd)}{" "}
              this month
            </span>
          ) : null}
          <RelativeTime date={brand.updatedAt} />
        </span>
      </Link>
      <RowMenu
        label={`Actions for ${brand.name}`}
        items={[
          { label: "Open", href },
          { label: "Products", href: `${href}/products` },
          { label: "Edit Brand DNA", href: `${href}/dna` },
        ]}
      />
    </li>
  );
}

/**
 * No brands yet: the empty state with the swatch fan (D170; it replaced Figma's Brands/Empty
 * card, whose words and New brand button it keeps).
 */
function NoBrands() {
  return (
    <EmptyState
      art="brands"
      title="No brands yet"
      action={
        <Button asChild size="compact" className="h-7.5">
          <Link href="/brands/new">
            <PlusFigmaIcon />
            New brand
          </Link>
        </Button>
      }
    >
      Add a brand from its website: Lander reads its name, colours, fonts and
      voice, and every page you build wears them.
    </EmptyState>
  );
}

/**
 * Brand rows while they load: the 20 px mark and the prefix in their column, the name, then the
 * website, product count and last change.
 */
export function BrandsListSkeleton() {
  return (
    <SkeletonTray>
      {[120, 96, 144].map((name) => (
        <SkeletonRow
          key={name}
          leading={
            <span className="flex w-24.25 shrink-0 items-center gap-2.5">
              <SkeletonMark size={20} />
              <SkeletonText className="text-type-caption-1" width={28} />
            </span>
          }
          name={name}
          meta={[112, 64, 76]}
          menu
        />
      ))}
    </SkeletonTray>
  );
}
