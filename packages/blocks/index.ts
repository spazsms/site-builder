import { defineBlock } from "@site-builder/renderer";
import { Block as Contact } from "./form-contact/Block";
import { schema as contactSchema } from "./form-contact/schema";
import { Block as Journey } from "./scene-journey/Block";
import { schema as journeySchema } from "./scene-journey/schema";
import { Block as Reveal } from "./scene-reveal/Block";
import { schema as revealSchema } from "./scene-reveal/schema";
import { Block as Orbit } from "./scene-orbit/Block";
import { schema as orbitSchema } from "./scene-orbit/schema";
import { Block as Parallax } from "./hero-parallax/Block";
import { schema as parallaxSchema } from "./hero-parallax/schema";
import { Block as SplitText } from "./motion-split-text/Block";
import { schema as splitTextSchema } from "./motion-split-text/schema";
import { Block as Marquee } from "./motion-marquee/Block";
import { schema as marqueeSchema } from "./motion-marquee/schema";
import { Block as Counters } from "./motion-counters/Block";
import { schema as countersSchema } from "./motion-counters/schema";
import { Block as Cta } from "./content-cta/Block";
import { schema as ctaSchema } from "./content-cta/schema";
import { Block as Faq } from "./content-faq/Block";
import { schema as faqSchema } from "./content-faq/schema";
import { Block as Features } from "./content-features/Block";
import { schema as featuresSchema } from "./content-features/schema";
import { Block as Footer } from "./content-footer/Block";
import { schema as footerSchema } from "./content-footer/schema";
import { Block as Hero } from "./content-hero/Block";
import { schema as heroSchema } from "./content-hero/schema";
import { Block as Nav } from "./content-nav/Block";
import { schema as navSchema } from "./content-nav/schema";
import { Block as Pricing } from "./content-pricing/Block";
import { schema as pricingSchema } from "./content-pricing/schema";
import { Block as Specs } from "./content-specs/Block";
import { schema as specsSchema } from "./content-specs/schema";

export { blockInspectors, blockLabels } from "./labels";
export { parkedAt, viewpointListOf, viewpointsOf, type Viewpoint } from "./viewpoints";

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
  defineBlock({ type: "content.specs", schema: specsSchema, component: Specs }),
  defineBlock({ type: "content.pricing", schema: pricingSchema, component: Pricing }),
  defineBlock({ type: "content.faq", schema: faqSchema, component: Faq }),
  defineBlock({ type: "form.contact", schema: contactSchema, component: Contact }),
  defineBlock({ type: "hero.parallax", schema: parallaxSchema, component: Parallax }),
  defineBlock({ type: "motion.split-text", schema: splitTextSchema, component: SplitText }),
  defineBlock({ type: "motion.marquee", schema: marqueeSchema, component: Marquee }),
  defineBlock({ type: "motion.counters", schema: countersSchema, component: Counters }),
  defineBlock({ type: "scene.orbit", schema: orbitSchema, component: Orbit }),
  defineBlock({ type: "scene.journey", schema: journeySchema, component: Journey }),
  defineBlock({ type: "scene.reveal", schema: revealSchema, component: Reveal }),
];
