import { type ComponentProps } from "react";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

type SelectFieldProps = Omit<ComponentProps<typeof NativeSelect>, "children"> & {
  id: string;
  label: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  error?: string;
};

/**
 * Native <select>: keyboard, screen-reader and mobile pickers work out of the box, and it
 * plugs straight into react-hook-form's register().
 */
export function SelectField({ id, label, options, error, className, ...props }: SelectFieldProps) {
  const errorId = error ? `${id}-error` : undefined;
  return (
    <Field data-invalid={error ? true : undefined} className={className}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NativeSelect
        id={id}
        className="w-full"
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        {...props}
      >
        {options.map((option) => (
          <NativeSelectOption key={option.value} value={option.value}>
            {option.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </Field>
  );
}
