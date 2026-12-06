import type { Station } from "./schema";

export function Card({ station }: { station: Station }) {
  return (
    <>
      <p className="text-sm font-medium text-primary">{station.eyebrow ?? station.label}</p>
      <h2 className="mt-2 font-heading text-2xl font-semibold">
        {station.heading ?? station.label}
      </h2>
      {station.body && <p className="mt-3 text-muted-foreground">{station.body}</p>}
    </>
  );
}
