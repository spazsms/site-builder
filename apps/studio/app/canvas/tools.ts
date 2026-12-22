export type Tool = "select" | "pan" | "rect" | "sphere" | "free";

/** The tools that draw a shape: only a role that may edit has them. */
export const SHAPE_TOOLS = ["rect", "sphere", "free"] as const;
export const isShapeTool = (tool: Tool): tool is (typeof SHAPE_TOOLS)[number] =>
  (SHAPE_TOOLS as readonly string[]).includes(tool);
