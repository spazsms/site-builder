import { z } from "zod";

// Zod probes `new Function` when it builds an object schema, to compile faster parsers. Under a
// strict Content Security Policy the browser reports that probe as a violation, so a page skips it.
// Import it as the app's first module (`@site-builder/schema/jitless`): the probe runs once, when the
// first object schema is built, and the site's other packages build theirs while they load.
if (typeof document !== "undefined") z.config({ jitless: true });
