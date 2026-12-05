import { createMemoryProvider } from "@site-builder/sdk";
import demo from "../../../../templates/demo.json";

const provider = createMemoryProvider([demo]);

export const getSite = () => provider.getPublishedSite("site_kestrel");
