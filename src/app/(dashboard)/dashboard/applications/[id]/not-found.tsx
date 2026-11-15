import { FileQuestion } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/features/dashboard/empty-state";
import { Button } from "@/components/ui/button";

/**
 * Shown for unknown ids and for other users' applications alike: the page never reveals
 * whether an id exists (same rule as the API's 404).
 */
export default function ApplicationNotFound() {
  return (
    <EmptyState
      icon={FileQuestion}
      title="Application not found"
      description="It may have been deleted, or the link is wrong."
      action={
        <Button variant="outline" asChild>
          <Link href="/dashboard/applications">Back to applications</Link>
        </Button>
      }
    />
  );
}
