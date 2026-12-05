/** Stands in for a section this build cannot render, so one bad section never breaks the page. */
export function UnknownBlock({ id, type }: { id: string; type: string }) {
  return (
    <div id={id} data-unknown-block={type}>
      <p>This section is not available yet.</p>
    </div>
  );
}
