"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { applyServerErrors } from "@/components/features/forms/apply-server-errors";
import { FormAlert } from "@/components/features/forms/form-alert";
import { TextareaField } from "@/components/features/forms/textarea-field";
import { Button } from "@/components/ui/button";
import {
  RESUME_MAX_LENGTH,
  resumeInputSchema,
  type ResumeFormValues,
  type ResumeInput,
} from "@/schemas/ai";
import { callAction } from "@/lib/call-action";
import { saveResumeAction } from "@/server/actions/profile-actions";

export function ResumeForm({ initialResume }: { initialResume: string | null }) {
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    watch,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ResumeFormValues, unknown, ResumeInput>({
    resolver: zodResolver(resumeInputSchema),
    defaultValues: { resumeText: initialResume ?? "" },
  });

  const length = (watch("resumeText") ?? "").length;

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const result = await callAction(() => saveResumeAction(values));
    if (!result.ok) {
      setFormError(applyServerErrors(result.error, setError, ["resumeText"]));
      return;
    }
    // The saved value becomes the new baseline, so "Save" is disabled until the next edit.
    reset({ resumeText: values.resumeText ?? "" });
    toast.success(values.resumeText ? "Resume saved." : "Resume cleared.");
  });

  return (
    <form onSubmit={onSubmit} noValidate aria-busy={isSubmitting} className="flex flex-col gap-3">
      <FormAlert message={formError} />
      <TextareaField
        id="resume-text"
        label="Resume"
        rows={18}
        placeholder="Paste your resume as plain text: summary, experience, skills, education…"
        className="[&_textarea]:font-mono [&_textarea]:text-sm"
        aria-describedby="resume-text-count"
        error={errors.resumeText?.message}
        // register() fills the field only once hydrated; defaultValue puts the saved resume in
        // the server-rendered HTML, so it is visible (not an empty box) before JS loads.
        defaultValue={initialResume ?? ""}
        {...register("resumeText")}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p
          id="resume-text-count"
          className={
            length > RESUME_MAX_LENGTH
              ? "text-sm text-destructive"
              : "text-sm text-muted-foreground"
          }
        >
          {length.toLocaleString("en-US")} / {RESUME_MAX_LENGTH.toLocaleString("en-US")} characters
        </p>
        <Button type="submit" disabled={isSubmitting || !isDirty}>
          {isSubmitting ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
          Save resume
        </Button>
      </div>
    </form>
  );
}
