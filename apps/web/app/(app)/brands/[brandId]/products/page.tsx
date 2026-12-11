import type { Metadata } from "next";
import { Suspense } from "react";

import { BrandColumn } from "@/components/app/brand-frame";
import { EmptyState } from "@/components/app/empty-state";
import {
  AddProduct,
  AddProductSkeleton,
} from "@/components/features/products/add-product";
import {
  ProductsList,
  ProductsListSkeleton,
} from "@/components/features/products/products-list";
import { getSessionContext } from "@/lib/auth/session";
import { getBrandProducts } from "@/lib/products/queries";

import { loadBrand } from "../brand";

export const metadata: Metadata = { title: "Products" };

export default function BrandProductsPage({
  params,
}: PageProps<"/brands/[brandId]/products">) {
  return (
    <Suspense
      fallback={
        <AddProductSkeleton>
          <BrandColumn width="list">
            <ProductsListSkeleton />
          </BrandColumn>
        </AddProductSkeleton>
      }
    >
      <Products params={params} />
    </Suspense>
  );
}

async function Products({ params }: { params: Promise<{ brandId: string }> }) {
  const brand = await loadBrand(params);
  const { currentOrg } = await getSessionContext();
  const products = await getBrandProducts(currentOrg.id, brand.row.id);
  const site = brand.row.url
    ? new URL(brand.row.url).origin
    : "https://brand.com";
  // A product added by hand starts in the currency the brand's other products use.
  const currency = products.find((p) => p.currency)?.currency ?? "USD";
  return (
    <AddProduct
      brandId={brand.row.id}
      placeholder={`${site}/products/…`}
      currency={currency}
    >
      <BrandColumn width="list">
        {products.length > 0 ? (
          <ProductsList
            brand={{
              id: brand.row.id,
              name: brand.row.name,
              emoji: brand.row.emoji,
              primary: brand.primary,
            }}
            products={products}
          />
        ) : (
          <EmptyState art="products" title="No products yet">
            Paste a product page above and Lander reads its name, price, photos
            and selling points. Or add one by hand.
          </EmptyState>
        )}
      </BrandColumn>
    </AddProduct>
  );
}
