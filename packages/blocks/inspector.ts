/** The minimum a block tells the studio about itself. Controls arrive in Phase 2. */
export interface Inspector<Props> {
  label: string;
  fields: Record<keyof Props, { label: string }>;
}
