import { ApiError } from "@site-builder/sdk";
import { Button } from "@site-builder/ui/components/button";
import { Input } from "@site-builder/ui/components/input";
import { Label } from "@site-builder/ui/components/label";
import { Box } from "lucide-react";
import { useState, type FormEvent } from "react";
import { redirect, useNavigate, useSearchParams } from "react-router";
import { auth } from "../lib/data";
import { signIn, signOut } from "../lib/session";

// Without sessions (json-file) everyone is the local owner: there is nothing to sign in to.
export function clientLoader() {
  if (!auth) return redirect("/");
  return null;
}

export default function SignIn() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const field = (name: string) => {
      const value = form.get(name);
      return typeof value === "string" ? value : "";
    };
    setPending(true);
    setError(null);
    try {
      const me = await signIn(field("email"), field("password"));
      if (me) return void (await navigate("/"));
      await signOut();
      setError("This account has no access to this site. Ask an owner to add you.");
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Could not sign in. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-background p-6">
      <form
        onSubmit={(event) => void submit(event)}
        className="w-full max-w-sm space-y-5 rounded-xl border bg-card p-6 shadow-sm"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex size-[30px] items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Box className="size-4" aria-hidden="true" />
          </div>
          <h1 className="text-base font-semibold">Sign in to the studio</h1>
        </div>
        {params.has("expired") && (
          <p role="status" className="rounded-lg bg-muted p-3 text-muted-foreground">
            Your session ended. Sign in again to keep editing: your changes are kept.
          </p>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </div>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </main>
  );
}
