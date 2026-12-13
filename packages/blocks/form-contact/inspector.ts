import type { Inspector } from "../inspector";
import type { Props } from "./schema";

export const inspector: Inspector<Props> = {
  label: "Contact form",
  fields: {
    formId: {
      label: "Form name",
      help: "Submissions are grouped under this name. Letters, digits, _ and - only.",
    },
    heading: { label: "Heading" },
    fields: { label: "Fields", itemLabel: "Field" },
    "fields.label": { label: "Label" },
    "fields.name": {
      label: "Key",
      help: "How the answer is stored, such as email. Letters, digits, _ and - only.",
    },
    "fields.type": { label: "Kind" },
    "fields.required": { label: "Required" },
    submitLabel: { label: "Button text" },
    successMessage: { label: "Thank-you message", help: "Shown after the form is sent." },
  },
};
