"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { applyServerErrors } from "@/components/features/forms/apply-server-errors";
import { FormAlert } from "@/components/features/forms/form-alert";
import { SelectField } from "@/components/features/forms/select-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  FOLLOW_UP_DAY_OPTIONS,
  reminderSettingsSchema,
  type ReminderSettings,
  type ReminderSettingsFormValues,
} from "@/schemas/reminders";
import { callAction } from "@/lib/call-action";
import { saveReminderSettingsAction } from "@/server/actions/reminder-actions";

const DAY_OPTIONS = FOLLOW_UP_DAY_OPTIONS.map((days) => ({
  value: String(days),
  label: `${days} days`,
}));

export function ReminderSettingsForm({ initial }: { initial: ReminderSettings }) {
  const [formError, setFormError] = useState<string | null>(null);
  // A value saved through the API may not be one of the preset choices: keep it selectable.
  const options = DAY_OPTIONS.some((option) => option.value === String(initial.followUpDays))
    ? DAY_OPTIONS
    : [
        ...DAY_OPTIONS,
        { value: String(initial.followUpDays), label: `${initial.followUpDays} days` },
      ];

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ReminderSettingsFormValues, unknown, ReminderSettings>({
    resolver: zodResolver(reminderSettingsSchema),
    defaultValues: {
      remindersEnabled: initial.remindersEnabled,
      followUpDays: String(initial.followUpDays),
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const result = await callAction(() => saveReminderSettingsAction(values));
    if (!result.ok) {
      setFormError(applyServerErrors(result.error, setError, ["followUpDays"]));
      return;
    }
    reset({ remindersEnabled: values.remindersEnabled, followUpDays: String(values.followUpDays) });
    toast.success("Reminder settings saved.");
  });

  return (
    <form onSubmit={onSubmit} noValidate aria-busy={isSubmitting} className="flex flex-col gap-5">
      <FormAlert message={formError} />

      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <Label htmlFor="reminders-enabled">Email me follow-up reminders</Label>
          <p id="reminders-enabled-hint" className="text-sm text-muted-foreground">
            At most one email a day, listing the applications still waiting for an answer.
          </p>
        </div>
        <Switch
          id="reminders-enabled"
          aria-describedby="reminders-enabled-hint"
          className="mt-0.5"
          // Server-rendered checked state, before register() takes over on hydration.
          defaultChecked={initial.remindersEnabled}
          {...register("remindersEnabled")}
        />
      </div>

      <SelectField
        id="follow-up-days"
        label="Remind me when an application has had no answer for"
        options={options}
        error={errors.followUpDays?.message}
        className="max-w-xs"
        {...register("followUpDays")}
      />

      <div>
        <Button type="submit" disabled={isSubmitting || !isDirty}>
          {isSubmitting ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
          Save
        </Button>
      </div>
    </form>
  );
}
