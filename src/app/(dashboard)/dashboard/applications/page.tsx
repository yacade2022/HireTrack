import { List, Plus, SearchX } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ApplicationFilters } from "@/components/features/applications/application-filters";
import { ApplicationFormDialog } from "@/components/features/applications/application-form-dialog";
import { ApplicationsTable } from "@/components/features/applications/applications-table";
import { emptyFormValues } from "@/components/features/applications/form-values";
import { PaginationNav } from "@/components/features/applications/pagination-nav";
import { EmptyState } from "@/components/features/dashboard/empty-state";
import { PageHeader } from "@/components/features/dashboard/page-header";
import { Button } from "@/components/ui/button";
import { pageHref } from "@/lib/pagination";
import { dropEmptyParams, listApplicationsQuerySchema } from "@/schemas/application";
import { requireUser } from "@/server/auth/session";
import { listApplications } from "@/server/services/application-service";
import { listCompanyOptions } from "@/server/services/company-service";

export const metadata: Metadata = { title: "Applications" };

const BASE_PATH = "/dashboard/applications";

type ApplicationsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** Keeps only single-valued params (?status=a&status=b → first one). */
function flattenParams(raw: Record<string, string | string[] | undefined>) {
  return Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]),
  );
}

export default async function ApplicationsPage({ searchParams }: ApplicationsPageProps) {
  const user = await requireUser();
  const params = dropEmptyParams(flattenParams(await searchParams));
  // A hand-edited or outdated URL must not crash the page: fall back to the default view.
  const parsed = listApplicationsQuerySchema.safeParse(params);
  const query = parsed.success ? parsed.data : listApplicationsQuerySchema.parse({});

  const [result, companies] = await Promise.all([
    listApplications(user.id, query),
    listCompanyOptions(user.id),
  ]);
  // Past the last page (the last item of a page was deleted, or a stale link): without this the
  // list would be empty and claim "No applications yet" while there are some.
  if (result.total > 0 && query.page > result.totalPages) {
    redirect(pageHref(BASE_PATH, params, result.totalPages));
  }
  const hasFilters = Boolean(query.q || query.status || query.remote || query.from || query.to);
  const summary = `${result.total} application${result.total === 1 ? "" : "s"}${hasFilters ? " match these filters" : ""}`;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Applications"
        description="Search, filter and sort every application."
        actions={
          <ApplicationFormDialog
            initialValues={emptyFormValues()}
            companyNames={companies.map((company) => company.name)}
            trigger={
              <Button>
                <Plus aria-hidden />
                New application
              </Button>
            }
          />
        }
      />

      {/* Keyed by the query so the uncontrolled inputs pick up URL changes (back button, Clear). */}
      <ApplicationFilters key={JSON.stringify(query)} query={query} />
      {!parsed.success ? (
        <p role="status" className="text-sm text-muted-foreground">
          Some filters in the address were invalid and have been ignored.
        </p>
      ) : null}

      <p role="status" className="text-sm text-muted-foreground">
        {summary}
      </p>

      {result.items.length > 0 ? (
        <>
          <ApplicationsTable applications={result.items} caption={summary} />
          <PaginationNav
            page={result.page}
            totalPages={result.totalPages}
            params={params}
            basePath={BASE_PATH}
          />
        </>
      ) : hasFilters ? (
        <EmptyState
          icon={SearchX}
          title="No matching applications"
          description="Try a different search or remove some filters."
        />
      ) : (
        <EmptyState
          icon={List}
          title="No applications yet"
          description="Applications you add, from here or from the board, will be listed here."
        />
      )}
    </div>
  );
}
