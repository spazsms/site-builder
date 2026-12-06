import { QueryClientProvider } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { createContext, use, useState } from "react";
import type { ReactNode } from "react";
import type { SiteDataProvider } from "../provider";
import { createQueryClient } from "./queries";

const ProviderContext = createContext<SiteDataProvider | null>(null);

/** Gives hooks the data provider and a query client. Pass `client` to share one with route loaders. */
export function SiteDataRoot(props: {
  provider: SiteDataProvider;
  client?: QueryClient;
  children: ReactNode;
}) {
  const [own] = useState(createQueryClient);
  return (
    <ProviderContext value={props.provider}>
      <QueryClientProvider client={props.client ?? own}>{props.children}</QueryClientProvider>
    </ProviderContext>
  );
}

export function useSiteDataProvider(): SiteDataProvider {
  const provider = use(ProviderContext);
  if (!provider) throw new Error("Wrap the app in <SiteDataRoot provider={...}>");
  return provider;
}
