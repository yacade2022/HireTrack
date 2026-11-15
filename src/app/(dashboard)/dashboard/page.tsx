import { Plus, SquareKanban } from "lucide-react";
import type { Metadata } from "next";
import { ApplicationFormDialog } from "@/components/features/applications/application-form-dialog";
import { emptyFormValues } from "@/components/features/applications/form-values";
import { EmptyState } from "@/components/features/dashboard/empty-state";
import { PageHeader } from "@/components/features/dashboard/page-header";
import { KanbanBoard } from "@/components/features/kanban/kanban-board";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/server/auth/session";
import { getBoard } from "@/server/services/application-service";
import { listCompanyOptions } from "@/server/services/company-service";

export const metadata: Metadata = { title: "Board" };

export default async function BoardPage() {
  const user = await requireUser();
  const [applications, companies] = await Promise.all([
    getBoard(user.id),
    listCompanyOptions(user.id),
  ]);
  const companyNames = companies.map((company) => company.name);

  const newApplicationButton = (
    <ApplicationFormDialog
      initialValues={emptyFormValues()}
      companyNames={companyNames}
      trigger={
        <Button>
          <Plus aria-hidden />
          New application
        </Button>
      }
    />
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Board"
        description="Drag applications between stages as your job search progresses."
        actions={newApplicationButton}
      />
      {applications.length === 0 ? (
        <EmptyState
          icon={SquareKanban}
          title="Your board is empty"
          description="Add the first job you are interested in. You can move it across stages as things progress."
          action={newApplicationButton}
        />
      ) : (
        <KanbanBoard applications={applications} companyNames={companyNames} />
      )}
    </div>
  );
}
