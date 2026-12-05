import { SafeUrlSchema } from "@site-builder/schema";
import { z } from "zod";

export const LinkSchema = z.object({ label: z.string().min(1).max(40), href: SafeUrlSchema });
