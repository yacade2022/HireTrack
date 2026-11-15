import { type ComponentProps } from "react";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";

type TextareaFieldProps = ComponentProps<typeof Textarea> & {
  id: string;
  label: string;
  error?: string;
  /** Visually hide the label (it stays available to screen readers). */
  hideLabel?: boolean;
};

export function TextareaField({
  id,
  label,
  error,
  hideLabel = false,
  className,
  "aria-describedby": describedBy,
  ...props
}: TextareaFieldProps) {
  const errorId = error ? `${id}-error` : undefined;
  // Merged with a caller-provided description (e.g. a character counter), not replaced by it.
  const describedByIds = [errorId, describedBy].filter(Boolean).join(" ") || undefined;
  return (
    <Field data-invalid={error ? true : undefined} className={className}>
      <FieldLabel htmlFor={id} className={hideLabel ? "sr-only" : undefined}>
        {label}
      </FieldLabel>
      <Textarea
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedByIds}
        {...props}
      />
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </Field>
  );
}
