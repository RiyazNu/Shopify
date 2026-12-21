import { withStorefrontRateLimit } from "@shopify/hydrogen";

import { buildSitemapXml } from "~/lib/sitemap";
import { storefrontClientContext } from "~/lib/storefront";

import type { Route } from "./+types/sitemap[.]xml";

export const loader = withStorefrontRateLimit(async ({ context, url }: Route.LoaderArgs) => {
  const storefrontClient = context.get(storefrontClientContext);
  const xml = await buildSitemapXml(storefrontClient, url.origin);

  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": `public, max-age=${60 * 60}`,
    },
  });
});

