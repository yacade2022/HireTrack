import { FieldSeparator } from "@/components/ui/field";
import { isDemoEnabled, isGitHubAuthEnabled } from "@/auth";
import { DemoSignInButton } from "./demo-sign-in-button";
import { GitHubSignInButton } from "./github-sign-in-button";

/** "or" separator + the one-click options that are configured (GitHub, demo). */
export function AlternativeSignIn({ callbackUrl }: { callbackUrl?: string }) {
  if (!isGitHubAuthEnabled && !isDemoEnabled) return null;

  return (
    <div className="flex flex-col gap-3">
      <FieldSeparator>or</FieldSeparator>
      {isGitHubAuthEnabled ? <GitHubSignInButton callbackUrl={callbackUrl} /> : null}
      {isDemoEnabled ? <DemoSignInButton /> : null}
    </div>
  );
}
