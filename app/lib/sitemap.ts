import { Cache, gql } from "@shopify/hydrogen";

import type { RequestStorefrontClient } from "~/lib/storefront";

const SITEMAP_PAGE_SIZE = 250;
const MAX_SITEMAP_PAGES = 10;

const SITEMAP_PRODUCTS_QUERY = gql(`
  query SitemapProducts($first: Int!, $after: String) {
    products(first: $first, after: $after) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        handle
        updatedAt
      }
    }
  }
`);

const SITEMAP_COLLECTIONS_QUERY = gql(`
  query SitemapCollections($first: Int!, $after: String) {
    collections(first: $first, after: $after) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        handle
        updatedAt
      }
    }
  }
`);

type SitemapNode = {
  handle: string;
  updatedAt: string;
};

type SitemapUrlEntry = {
  loc: string;
  lastmod?: string;
  changefreq?: "daily" | "weekly";
  priority?: string;
};

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

async function fetchPaginatedNodes(
  fetchPage: (after: string | undefined) => Promise<{
    nodes: readonly SitemapNode[];
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
  } | null>,
): Promise<SitemapNode[]> {
  const items: SitemapNode[] = [];
  let after: string | undefined;

  for (let page = 0; page < MAX_SITEMAP_PAGES; page++) {
    const connection = await fetchPage(after);
    if (!connection) break;

    items.push(...connection.nodes);
    if (!connection.pageInfo.hasNextPage || !connection.pageInfo.endCursor) break;
    after = connection.pageInfo.endCursor;
  }

  return items;
}

function renderUrlTag({ loc, lastmod, changefreq, priority }: SitemapUrlEntry): string {
  const lines = [`    <loc>${escapeXml(loc)}</loc>`];
  if (lastmod) lines.push(`    <lastmod>${escapeXml(lastmod)}</lastmod>`);
  if (changefreq) lines.push(`    <changefreq>${changefreq}</changefreq>`);
  if (priority) lines.push(`    <priority>${priority}</priority>`);
  return `  <url>\n${lines.join("\n")}\n  </url>`;
}

/** Builds a sitemap.xml document from the store's products and collections. */
export async function buildSitemapXml(
  storefrontClient: RequestStorefrontClient,
  origin: string,
): Promise<string> {
  const [products, collections] = await Promise.all([
    fetchPaginatedNodes(async (after) => {
      const { data, errors } = await storefrontClient.graphql(SITEMAP_PRODUCTS_QUERY, {
        variables: { first: SITEMAP_PAGE_SIZE, after },
        cache: Cache.long(),
      });
      if (errors?.length) console.error("Sitemap products errors:", errors);
      return data?.products ?? null;
    }),
    fetchPaginatedNodes(async (after) => {
      const { data, errors } = await storefrontClient.graphql(SITEMAP_COLLECTIONS_QUERY, {
        variables: { first: SITEMAP_PAGE_SIZE, after },
        cache: Cache.long(),
      });
      if (errors?.length) console.error("Sitemap collections errors:", errors);
      return data?.collections ?? null;
    }),
  ]);

  const entries: SitemapUrlEntry[] = [
    { loc: `${origin}/`, changefreq: "daily", priority: "1.0" },
    { loc: `${origin}/collections`, changefreq: "weekly", priority: "0.8" },
    ...collections.map((collection) => ({
      loc: `${origin}/collections/${encodeURIComponent(collection.handle)}`,
      lastmod: collection.updatedAt,
      changefreq: "weekly" as const,
      priority: "0.7",
    })),
    ...products.map((product) => ({
      loc: `${origin}/products/${encodeURIComponent(product.handle)}`,
      lastmod: product.updatedAt,
      changefreq: "daily" as const,
      priority: "0.8",
    })),
  ];

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries.map(renderUrlTag),
    "</urlset>",
    "",
  ].join("\n");
}

