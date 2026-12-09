/** An upload the pipeline refuses. `message` is safe to show the person who uploaded it. */
export class PipelineError extends Error {
  readonly code: "invalid" | "external-resource" | "unsupported";

  constructor(code: PipelineError["code"], message: string) {
    super(message);
    this.name = "PipelineError";
    this.code = code;
  }
}
