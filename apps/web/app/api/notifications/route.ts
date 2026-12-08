import { NextResponse } from "next/server";

import { getApiSession, unauthorized } from "@/lib/auth/api-session";
import {
  notificationGroup,
  notificationHref,
} from "@/lib/notifications/groups";

/** The worker keeps a user's newest 120 notifications (app/notifications.py): the tray gets all. */
const KEEP = 120;

/**
 * The user's notifications (RLS: own rows only), each with its group, what it was about and where
 * it opens (the tray, D154), and how many are unread outside Archived.
 */
export async function GET() {
  const session = await getApiSession();
  if (!session) return unauthorized();
  const { supabase } = session;

  const [list, unread] = await Promise.all([
    supabase
      .from("notifications")
      .select(
        "id, kind, title, body, read_at, archived_at, created_at, job_id, build_id, job:jobs(kind, brand_id:payload->>brand_id, test_id:payload->>test_id, product_id:payload->>product_id, template_id:payload->>template_id), build:builds(key, title)",
      )
      .order("created_at", { ascending: false })
      .limit(KEEP),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null)
      .is("archived_at", null),
  ]);
  const error = list.error ?? unread.error;
  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });
  const rows = list.data ?? [];

  // What the jobs were about, looked up once for the whole list.
  const ids = (key: "brand_id" | "test_id" | "product_id") => [
    ...new Set(
      rows
        .map((note) => note.job?.[key])
        .filter((id): id is string => typeof id === "string"),
    ),
  ];
  const [tests, brands, products] = await Promise.all([
    lookup(ids("test_id"), (testIds) =>
      supabase
        .from("split_tests")
        .select("id, name, number, brand:brands(prefix)")
        .in("id", testIds),
    ),
    lookup(ids("brand_id"), (brandIds) =>
      supabase.from("brands").select("id, name").in("id", brandIds),
    ),
    lookup(ids("product_id"), (productIds) =>
      supabase
        .from("products")
        .select("id, name, brand_id")
        .in("id", productIds),
    ),
  ]);

  const notifications = rows.map((note) => {
    const job = note.job;
    const group = notificationGroup(note.kind, job?.kind ?? null);
    const test = job?.test_id ? tests.get(job.test_id) : undefined;
    const brand = job?.brand_id ? brands.get(job.brand_id) : undefined;
    const product = job?.product_id ? products.get(job.product_id) : undefined;
    const subject = note.build
      ? `${note.build.key} · ${note.build.title}`
      : test
        ? `${test.brand ? `${test.brand.prefix}-T${test.number} · ` : ""}${test.name}`
        : (product?.name ?? brand?.name ?? null);
    return {
      id: note.id,
      kind: note.kind,
      title: note.title,
      body: note.body,
      read_at: note.read_at,
      archived_at: note.archived_at,
      created_at: note.created_at,
      job_id: note.job_id,
      build_id: note.build_id,
      group,
      subject,
      href: notificationHref(group, {
        buildId: note.build_id,
        jobKind: job?.kind ?? null,
        brandId: job?.brand_id ?? null,
        testId: job?.test_id ?? null,
        productId: job?.product_id ?? null,
        productBrandId: product?.brand_id ?? null,
        templateId: job?.template_id ?? null,
      }),
    };
  });
  return NextResponse.json({ notifications, unread: unread.count ?? 0 });
}

/** Rows by id for the ids given (none asked, none fetched); a failed lookup just leaves names out. */
async function lookup<Row extends { id: string }>(
  ids: string[],
  query: (ids: string[]) => PromiseLike<{ data: Row[] | null; error: unknown }>,
): Promise<Map<string, Row>> {
  if (ids.length === 0) return new Map();
  const { data } = await query(ids);
  return new Map((data ?? []).map((row) => [row.id, row]));
}
