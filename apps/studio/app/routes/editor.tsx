import { useDraft, useMe, draftOptions, meOptions } from "@site-builder/sdk/react";
import { EditorLayout } from "../components/editor-layout";
import { TopBar } from "../components/top-bar";
import { provider, queryClient, SITE_ID } from "../lib/data";

// Warm the cache before the screen renders, so the top bar never flashes empty.
export async function clientLoader() {
  await Promise.all([
    queryClient.ensureQueryData(draftOptions(provider, SITE_ID)),
    queryClient.ensureQueryData(meOptions(provider)),
  ]);
  return null;
}

export default function Editor() {
  const doc = useDraft(SITE_ID).data?.doc;
  const me = useMe().data;
  if (!doc) return null;
  // shortcut: the first page stands in for the current page until selection exists (step 7).
  const page = doc.pages[0]!;
  return (
    <EditorLayout
      top={
        <TopBar
          siteName={doc.site.name}
          pageName={page.path === "/" ? "Home" : page.path}
          me={me ?? null}
        />
      }
    />
  );
}
