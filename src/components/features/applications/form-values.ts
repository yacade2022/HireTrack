import type { ApplicationStatus, RemoteType } from "@/generated/prisma/enums";
import {
  APPLICATION_STATUSES,
  CURRENCIES,
  REMOTE_LABELS,
  REMOTE_TYPES,
  STATUS_META,
  type Currency,
} from "@/lib/application-meta";
import { toDateInputValue } from "@/lib/format";
import type { ApplicationFormValues } from "@/schemas/application";

export const STATUS_OPTIONS = APPLICATION_STATUSES.map((value) => ({
  value,
  label: STATUS_META[value].label,
}));
export const REMOTE_OPTIONS = REMOTE_TYPES.map((value) => ({ value, label: REMOTE_LABELS[value] }));
export const CURRENCY_OPTIONS = CURRENCIES.map((value) => ({ value, label: value }));

export function emptyFormValues(status: ApplicationStatus = "WISHLIST"): ApplicationFormValues {
  return {
    jobTitle: "",
    companyName: "",
    status,
    remote: "ONSITE",
    location: "",
    jobUrl: "",
    jobDescription: "",
    salaryMin: "",
    salaryMax: "",
    currency: "EUR",
    appliedAt: "",
  };
}

type EditableApplication = {
  jobTitle: string;
  company: { name: string };
  status: ApplicationStatus;
  remote: RemoteType;
  location: string | null;
  jobUrl: string | null;
  jobDescription: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string;
  appliedAt: Date | null;
};

const isCurrency = (value: string): value is Currency =>
  (CURRENCIES as readonly string[]).includes(value);

/** Database record → strings for the edit form inputs. */
export function toFormValues(application: EditableApplication): ApplicationFormValues {
  return {
    jobTitle: application.jobTitle,
    companyName: application.company.name,
    status: application.status,
    remote: application.remote,
    location: application.location ?? "",
    jobUrl: application.jobUrl ?? "",
    jobDescription: application.jobDescription ?? "",
    salaryMin: application.salaryMin?.toString() ?? "",
    salaryMax: application.salaryMax?.toString() ?? "",
    currency: isCurrency(application.currency) ? application.currency : "EUR",
    appliedAt: toDateInputValue(application.appliedAt),
  };
}
