"""Products (BUILD_SPEC §7.2, §7.4, §7.5). `PulledProduct` is what `product_pull` reads from the
store or page; `ProductEnrichment` and `Briefing` are the AI passes' structured outputs. Field
names match the `products` table and its JSON columns where they overlap."""

from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, Field, model_validator

PullSource = Literal["shopify_json", "jsonld", "og", "h1"]


class ProductImage(BaseModel):
    source_url: str
    alt: str | None = None
    asset_id: UUID | None = None


class ProductVariant(BaseModel):
    name: str
    options: dict[str, str] = Field(default_factory=dict)
    price: Decimal | None = None
    compare_at_price: Decimal | None = None
    available: bool | None = None
    image_source_url: str | None = None
    image_asset_id: UUID | None = None


class PricingLine(BaseModel):
    """A way to buy other than one-off, e.g. a subscription from a Shopify selling plan."""

    label: str
    group: str | None = None
    price: Decimal | None = None
    compare_at_price: Decimal | None = None


class PulledProduct(BaseModel):
    handle: str
    name: str
    url: str
    vendor: str | None = None
    product_type: str | None = None
    currency: str | None = None
    # `price` is the regular price; `sale_price` is set only when the product sells for less.
    price: Decimal | None = None
    sale_price: Decimal | None = None
    description: str | None = None
    images: list[ProductImage] = Field(default_factory=list)
    variants: list[ProductVariant] = Field(default_factory=list)
    pricing_lines: list[PricingLine] = Field(default_factory=list)
    pull_source: PullSource


class Review(BaseModel):
    """One customer review a page publishes in its structured data (JSON-LD `Review`)."""

    body: str = Field(max_length=600)
    title: str | None = Field(default=None, max_length=200)
    author: str | None = Field(default=None, max_length=120)
    rating: Decimal | None = None
    best: Decimal | None = None


class ReviewSummary(BaseModel):
    """A product page's rating and reviews (JSON-LD `AggregateRating` and `Review`), for the
    Top 5 ranking's competitors (B2.4a). Everything is optional: many pages publish none."""

    rating: Decimal | None = None
    best: Decimal | None = None
    count: int | None = None
    reviews: list[Review] = Field(default_factory=list)


class ProductSpec(BaseModel):
    label: str
    value: str


class ProductEnrichment(BaseModel):
    """The enrichment pass's output (structured output schema)."""

    description: str
    usps: list[str]
    specs: list[ProductSpec]
    selling_context: str


class Audience(BaseModel):
    name: str
    description: str


class Briefing(BaseModel):
    """The wizard briefing (BUILD_SPEC §7.5): four audiences plus benefits, features and
    objections. Cached in `product_strategy` with kind `briefing`."""

    audiences: list[Audience]
    benefits: list[str]
    features: list[str]
    objections: list[str]


# Products by hand (B15.4a, D166) ----------------------------------------------------------------

MAX_PHOTOS = 24
Money = Annotated[Decimal, Field(ge=0, le=1_000_000, max_digits=12, decimal_places=2)]


class ManualProductRequest(BaseModel):
    """A product entered by hand: what a page needs to sell it. Specs and selling points are
    added afterwards on the product page."""

    org_id: UUID
    name: str = Field(min_length=1, max_length=200)
    price: Money | None = None
    sale_price: Money | None = None
    currency: str | None = Field(default=None, pattern=r"^[A-Z]{3}$")
    description: str | None = Field(default=None, max_length=5000)
    url: str | None = Field(default=None, max_length=2000, pattern=r"^https?://\S+$")

    @model_validator(mode="after")
    def _sale_below_price(self) -> "ManualProductRequest":
        if self.sale_price is not None and self.price is None:
            raise ValueError("Add the regular price too.")
        if self.sale_price is not None and self.price is not None and self.sale_price >= self.price:
            raise ValueError("The sale price must be lower than the price.")
        return self


class ManualProductCreated(BaseModel):
    id: UUID
    handle: str


class ProductPhotoUpload(BaseModel):
    org_id: UUID
    data_url: str = Field(min_length=1, max_length=12_000_000)


class ProductPhotoOrder(BaseModel):
    """The product's photos in their new order, by address; a photo left out is removed."""

    org_id: UUID
    photos: list[str] = Field(max_length=200)


class ProductPhoto(BaseModel):
    source_url: str
    asset_id: UUID | None = None
    alt: str | None = None
    url: str | None = None


class ProductPhotos(BaseModel):
    photos: list[ProductPhoto]
