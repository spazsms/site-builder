import { UnauthorizedError } from "@site-builder/sdk";
import type { Member } from "@site-builder/sdk";
import { meOptions, siteKeys } from "@site-builder/sdk/react";
import type { SiteDocument } from "@site-builder/schema";
import { useEffect } from "react";
import { useNavigate } from "react-router";
import { auth, provider, queryClient } from "./data";
import { useEditor } from "./editor-store";

export const SIGN_IN_EXPIRED = "/sign-in?expired=1";

// Whose edits the open document holds: a different user signing in must not save them.
let owner: string | null = null;

/** Opens `doc` in the editor for `user`, unless a document is already open (unsaved edits stay). */
export function openFor(userId: string, doc: SiteDocument) {
  if (useEditor.getState().doc) return;
  useEditor.getState().open(doc);
  owner = userId;
}

function forgetDocument() {
  useEditor.setState({ doc: null, role: null });
  useEditor.temporal.getState().clear();
  owner = null;
}

/**
 * Signs in and resolves with the user's membership (null: signed in, but not a member). The open
 * document survives when the same user signs in again, so edits made before a 401 are saved.
 */
export async function signIn(email: string, password: string): Promise<Member | null> {
  await auth!.signIn(email, password);
  const me = await queryClient.fetchQuery({ ...meOptions(provider), staleTime: 0 });
  if (owner !== null && owner !== me?.user.id) {
    forgetDocument();
    queryClient.removeQueries({ queryKey: siteKeys.all });
  }
  return me;
}

/** Signs out and drops everything this user had loaded. */
export async function signOut() {
  await auth?.signOut();
  forgetDocument();
  queryClient.clear();
}

/**
 * Sends the user to sign-in when the session ends: any query or save failing with 401, or `me()`
 * turning null. Navigation keeps the editor store, so unsaved edits wait there.
 */
export function useSignInWhenSessionEnds() {
  const navigate = useNavigate();
  useEffect(() => {
    if (!auth) return;
    const ended = () => {
      if (window.location.pathname !== "/sign-in") void navigate(SIGN_IN_EXPIRED);
    };
    const onError = (error: unknown) => {
      if (error instanceof UnauthorizedError) ended();
    };
    const offQueries = queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== "updated") return;
      if (event.action.type === "error") onError(event.action.error);
      const isMe = (event.query.queryKey as readonly unknown[])[0] === siteKeys.me()[0];
      if (isMe && event.action.type === "success" && event.query.state.data === null) ended();
    });
    const offMutations = queryClient.getMutationCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "error") onError(event.action.error);
    });
    return () => {
      offQueries();
      offMutations();
    };
  }, [navigate]);
}
