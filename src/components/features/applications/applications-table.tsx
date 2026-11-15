import Link from "next/link";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { REMOTE_LABELS } from "@/lib/application-meta";
import { formatDate, formatSalaryRange } from "@/lib/format";
import type { ApplicationSummary } from "@/server/repositories/application-repository";
import { StatusBadge } from "./status-badge";

export function ApplicationsTable({
  applications,
  caption,
}: {
  applications: ApplicationSummary[];
  caption: string;
}) {
  return (
    // Wide table on small screens: scroll horizontally instead of squashing columns.
    <div className="overflow-x-auto rounded-xl border">
      <Table>
        <TableCaption className="sr-only">{caption}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Job title</TableHead>
            <TableHead scope="col">Company</TableHead>
            <TableHead scope="col">Status</TableHead>
            <TableHead scope="col">Work mode</TableHead>
            <TableHead scope="col">Applied</TableHead>
            <TableHead scope="col">Salary</TableHead>
            <TableHead scope="col">Updated</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {applications.map((application) => (
            <TableRow key={application.id}>
              <TableCell className="font-medium">
                <Link
                  href={`/dashboard/applications/${application.id}`}
                  className="rounded-sm outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {application.jobTitle}
                </Link>
              </TableCell>
              <TableCell>{application.company.name}</TableCell>
              <TableCell>
                <StatusBadge status={application.status} />
              </TableCell>
              <TableCell>
                {REMOTE_LABELS[application.remote]}
                {application.location ? (
                  <span className="block text-xs text-muted-foreground">
                    {application.location}
                  </span>
                ) : null}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {application.appliedAt ? formatDate(application.appliedAt) : "—"}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {formatSalaryRange(
                  application.salaryMin,
                  application.salaryMax,
                  application.currency,
                ) ?? "—"}
              </TableCell>
              <TableCell className="whitespace-nowrap text-muted-foreground">
                {formatDate(application.updatedAt)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
