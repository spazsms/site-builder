import { defineBlock } from "@site-builder/renderer";
import { Block as Footer } from "./content-footer/Block";
import { schema as footerSchema } from "./content-footer/schema";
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
];
