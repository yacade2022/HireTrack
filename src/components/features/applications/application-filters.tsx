"use client";

import { Search } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { ListApplicationsQuery } from "@/schemas/application";
import { REMOTE_OPTIONS, STATUS_OPTIONS } from "./form-values";

const SORT_OPTIONS = [
  { value: "updated-desc", label: "Recently updated" },
  { value: "created-desc", label: "Newest first" },
  { value: "created-asc", label: "Oldest first" },
  { value: "applied-desc", label: "Applied (newest)" },
  { value: "applied-asc", label: "Applied (oldest)" },
  { value: "title-asc", label: "Job title (A–Z)" },
  { value: "company-asc", label: "Company (A–Z)" },
  { value: "salary-desc", label: "Highest salary" },
] as const;

const BASE_PATH = "/dashboard/applications";

/**
 * Filters live in the URL (shareable, bookmarkable, back button works) and are applied by
 * a GET form: it works without JavaScript, and with JS next/form turns the submit into a
 * client-side navigation. Selects and dates apply as soon as they change.
 */
export function ApplicationFilters({ query }: { query: ListApplicationsQuery }) {
  const submitOnChange = (event: ChangeEvent<HTMLSelectElement | HTMLInputElement>) =>
    event.currentTarget.form?.requestSubmit();
  const hasFilters = Boolean(query.q || query.status || query.remote || query.from || query.to);

  return (
    <Form
      action={BASE_PATH}
      role="search"
      aria-label="Filter applications"
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr_auto] lg:items-end"
    >
      <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-1">
        <Label htmlFor="filter-q">Search</Label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            id="filter-q"
            name="q"
            type="search"
            defaultValue={query.q ?? ""}
            placeholder="Job title, company, location…"
            className="pl-8"
          />
        </div>
      </div>

      <FilterSelect
        id="filter-status"
        name="status"
        label="Status"
        value={query.status}
        options={STATUS_OPTIONS}
        allLabel="All statuses"
        onChange={submitOnChange}
      />
      <FilterSelect
        id="filter-remote"
        name="remote"
        label="Work mode"
        value={query.remote}
        options={REMOTE_OPTIONS}
        allLabel="All modes"
        onChange={submitOnChange}
      />

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="filter-from">Applied from</Label>
        <Input
          id="filter-from"
          name="from"
          type="date"
          defaultValue={query.from ?? ""}
          max={query.to}
          onChange={submitOnChange}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="filter-to">Applied until</Label>
        <Input
          id="filter-to"
          name="to"
          type="date"
          defaultValue={query.to ?? ""}
          min={query.from}
          onChange={submitOnChange}
        />
      </div>

      <FilterSelect
        id="filter-sort"
        name="sort"
        label="Sort by"
        value={query.sort}
        options={SORT_OPTIONS}
        onChange={submitOnChange}
      />

      <div className="flex gap-2">
        <Button type="submit">Apply</Button>
        {hasFilters ? (
          <Button variant="ghost" asChild>
            <Link href={BASE_PATH}>Clear</Link>
          </Button>
        ) : null}
      </div>
    </Form>
  );
}

type FilterSelectProps = {
  id: string;
  name: string;
  label: string;
  value: string | undefined;
  options: ReadonlyArray<{ value: string; label: string }>;
  allLabel?: string;
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void;
};

function FilterSelect({ id, name, label, value, options, allLabel, onChange }: FilterSelectProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect
        id={id}
        name={name}
        defaultValue={value ?? ""}
        onChange={onChange}
        className="w-full"
      >
        {allLabel ? <NativeSelectOption value="">{allLabel}</NativeSelectOption> : null}
        {options.map((option) => (
          <NativeSelectOption key={option.value} value={option.value}>
            {option.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}
