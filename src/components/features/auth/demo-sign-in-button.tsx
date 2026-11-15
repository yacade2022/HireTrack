"use client";

import { LoaderCircle, Play } from "lucide-react";
import { useActionState } from "react";
import { FormAlert } from "@/components/features/forms/form-alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { demoSignInAction } from "@/server/actions/auth-actions";

type DemoSignInButtonProps = {
  variant?: "default" | "outline" | "secondary";
  size?: "default" | "lg";
  className?: string;
};

/** A plain <form>: it signs in even before JavaScript has loaded (progressive enhancement). */
export function DemoSignInButton({
  variant = "outline",
  size = "lg",
  className,
}: DemoSignInButtonProps) {
  const [state, formAction, isPending] = useActionState(demoSignInAction, null);

  return (
    <form action={formAction} className={cn("flex flex-col gap-3", className)}>
      <Button type="submit" variant={variant} size={size} disabled={isPending} className="w-full">
        {isPending ? <LoaderCircle className="animate-spin" aria-hidden /> : <Play aria-hidden />}
        Try the demo
      </Button>
      {state && !state.ok ? <FormAlert message={state.error.message} /> : null}
    </form>
  );
}
