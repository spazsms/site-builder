import type { Inspector } from "./inspector";
import { inspector as contentCta } from "./content-cta/inspector";
import { inspector as contentFaq } from "./content-faq/inspector";
import { inspector as contentFeatures } from "./content-features/inspector";
import { inspector as contentFooter } from "./content-footer/inspector";
import { inspector as contentHero } from "./content-hero/inspector";
import { inspector as contentNav } from "./content-nav/inspector";
import { inspector as contentPricing } from "./content-pricing/inspector";
import { inspector as contentSpecs } from "./content-specs/inspector";
import { inspector as heroParallax } from "./hero-parallax/inspector";
import { inspector as motionCounters } from "./motion-counters/inspector";
import { inspector as motionMarquee } from "./motion-marquee/inspector";
import { inspector as motionSplitText } from "./motion-split-text/inspector";
import { inspector as sceneJourney } from "./scene-journey/inspector";
import { inspector as sceneOrbit } from "./scene-orbit/inspector";
import { inspector as sceneReveal } from "./scene-reveal/inspector";

/** Display name of each block, by section type, for the studio's tree and selection label. */
export const blockLabels: Record<string, string> = Object.fromEntries(
  (
    [
      ["content.cta", contentCta],
      ["content.faq", contentFaq],
      ["content.features", contentFeatures],
      ["content.footer", contentFooter],
      ["content.hero", contentHero],
      ["content.nav", contentNav],
      ["content.pricing", contentPricing],
      ["content.specs", contentSpecs],
      ["hero.parallax", heroParallax],
      ["motion.counters", motionCounters],
      ["motion.marquee", motionMarquee],
      ["motion.split-text", motionSplitText],
      ["scene.journey", sceneJourney],
      ["scene.orbit", sceneOrbit],
      ["scene.reveal", sceneReveal],
    ] as [string, Inspector<never>][]
  ).map(([type, inspector]) => [type, inspector.label]),
);
