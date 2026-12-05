import { defineBlock } from "@site-builder/renderer";
import { Block as Cta } from "./content-cta/Block";
import { schema as ctaSchema } from "./content-cta/schema";
import { Block as Features } from "./content-features/Block";
import { schema as featuresSchema } from "./content-features/schema";
import { Block as Footer } from "./content-footer/Block";
import { schema as footerSchema } from "./content-footer/schema";
import { Block as Hero } from "./content-hero/Block";
import { schema as heroSchema } from "./content-hero/schema";
import { Block as Nav } from "./content-nav/Block";
import { schema as navSchema } from "./content-nav/schema";

/** Every block this package ships. Apps pass it to `createRegistry`. */
export const blocks = [
  defineBlock({ type: "content.nav", schema: navSchema, component: Nav, outsideMain: true }),
  defineBlock({
    type: "content.footer",
    schema: footerSchema,
    component: Footer,
    outsideMain: true,
  }),
  defineBlock({ type: "content.hero", schema: heroSchema, component: Hero }),
  defineBlock({ type: "content.features", schema: featuresSchema, component: Features }),
  defineBlock({ type: "content.cta", schema: ctaSchema, component: Cta }),
];
