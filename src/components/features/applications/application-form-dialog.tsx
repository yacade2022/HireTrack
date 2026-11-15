"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { applyServerErrors } from "@/components/features/forms/apply-server-errors";
import { FormAlert } from "@/components/features/forms/form-alert";
import { SelectField } from "@/components/features/forms/select-field";
import { TextareaField } from "@/components/features/forms/textarea-field";
import { TextField } from "@/components/features/forms/text-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  applicationFormSchema,
  type ApplicationFormValues,
  type ApplicationInput,
} from "@/schemas/application";
import { callAction } from "@/lib/call-action";
import {
  createApplicationAction,
  updateApplicationAction,
} from "@/server/actions/application-actions";
import { CURRENCY_OPTIONS, REMOTE_OPTIONS, STATUS_OPTIONS } from "./form-values";

const FIELDS = [
  "jobTitle",
  "companyName",
  "status",
  "remote",
  "location",
  "jobUrl",
  "jobDescription",
  "salaryMin",
  "salaryMax",
  "currency",
  "appliedAt",
] as const satisfies ReadonlyArray<keyof ApplicationFormValues>;

type ApplicationFormDialogProps = {
  trigger: ReactNode;
  initialValues: ApplicationFormValues;
  /** Existing company names, suggested while typing (a new name creates the company). */
  companyNames: readonly string[];
  /** Present in edit mode. */
  applicationId?: string;
};

export function ApplicationFormDialog({
  trigger,
  initialValues,
  companyNames,
  applicationId,
}: ApplicationFormDialogProps) {
  const isEdit = applicationId !== undefined;
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const idPrefix = useId();
  const fieldId = (name: string) => `${idPrefix}-${name}`;
  const companyListId = fieldId("company-options");

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ApplicationFormValues, unknown, ApplicationInput>({
    resolver: zodResolver(applicationFormSchema),
    defaultValues: initialValues,
  });

  function handleOpenChange(next: boolean) {
    // Fresh values each time the dialog opens (e.g. after the record changed elsewhere).
    if (next) {
      reset(initialValues);
      setFormError(null);
    }
    setOpen(next);
  }

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const result = await callAction(() =>
      isEdit ? updateApplicationAction(applicationId, values) : createApplicationAction(values),
    );

    if (!result.ok) {
      setFormError(applyServerErrors(result.error, setError, FIELDS));
      return;
    }
    toast.success(isEdit ? "Application updated." : "Application added.");
    setOpen(false);
  });

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit application" : "New application"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update the details of this application."
              : "Track a job you are interested in or have applied to."}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={onSubmit}
          noValidate
          aria-busy={isSubmitting}
          className="flex flex-col gap-5"
        >
          <FormAlert message={formError} />

          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              id={fieldId("jobTitle")}
              label="Job title"
              autoComplete="off"
              error={errors.jobTitle?.message}
              {...register("jobTitle")}
            />
            <TextField
              id={fieldId("companyName")}
              label="Company"
              list={companyListId}
              autoComplete="off"
              description="Pick an existing company or type a new one."
              error={errors.companyName?.message}
              {...register("companyName")}
            />
            <datalist id={companyListId}>
              {companyNames.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>

            <SelectField
              id={fieldId("status")}
              label="Status"
              options={STATUS_OPTIONS}
              error={errors.status?.message}
              {...register("status")}
            />
            <TextField
              id={fieldId("appliedAt")}
              label="Applied on"
              type="date"
              description="Set to today automatically when you leave the wishlist."
              error={errors.appliedAt?.message}
              {...register("appliedAt")}
            />

            <SelectField
              id={fieldId("remote")}
              label="Work mode"
              options={REMOTE_OPTIONS}
              error={errors.remote?.message}
              {...register("remote")}
            />
            <TextField
              id={fieldId("location")}
              label="Location"
              placeholder="Paris, France"
              error={errors.location?.message}
              {...register("location")}
            />

            <div className="grid grid-cols-[1fr_1fr_6rem] gap-3 sm:col-span-2">
              <TextField
                id={fieldId("salaryMin")}
                label="Salary min (yearly)"
                inputMode="numeric"
                placeholder="50000"
                error={errors.salaryMin?.message}
                {...register("salaryMin")}
              />
              <TextField
                id={fieldId("salaryMax")}
                label="Salary max (yearly)"
                inputMode="numeric"
                placeholder="60000"
                error={errors.salaryMax?.message}
                {...register("salaryMax")}
              />
              <SelectField
                id={fieldId("currency")}
                label="Currency"
                options={CURRENCY_OPTIONS}
                error={errors.currency?.message}
                {...register("currency")}
              />
            </div>

            <TextField
              id={fieldId("jobUrl")}
              label="Job posting URL"
              type="url"
              inputMode="url"
              placeholder="https://…"
              className="sm:col-span-2"
              error={errors.jobUrl?.message}
              {...register("jobUrl")}
            />
            <TextareaField
              id={fieldId("jobDescription")}
              label="Job description"
              rows={6}
              placeholder="Paste the job posting here. It is used for the AI analysis."
              className="sm:col-span-2"
              error={errors.jobDescription?.message}
              {...register("jobDescription")}
            />
          </div>

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
              {isEdit ? "Save changes" : "Add application"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
