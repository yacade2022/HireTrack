import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import type { AppError } from "@/lib/result";

/**
 * Pushes field errors returned by a server action into react-hook-form, so server-side
 * validation (e.g. "email already taken") shows next to the right input.
 * Returns the form-level message to display when no field could carry it.
 */
export function applyServerErrors<TValues extends FieldValues>(
  error: AppError,
  setError: UseFormSetError<TValues>,
  fieldNames: readonly Path<TValues>[],
): string | null {
  let attachedToField = false;

  for (const name of fieldNames) {
    const message = error.fieldErrors?.[name]?.[0];
    if (message) {
      setError(name, { type: "server", message }, { shouldFocus: !attachedToField });
      attachedToField = true;
    }
  }

  return attachedToField ? null : error.message;
}
