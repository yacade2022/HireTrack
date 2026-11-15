import "server-only";
import type { ApplicationStatus } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { paginate, type Paginated } from "@/lib/pagination";
import { positionAtEnd, positionAtIndex, rebalancedPositions } from "@/lib/position";
import { fail, ok, type Result } from "@/lib/result";
import type {
  ApplicationInput,
  ApplicationPatch,
  ListApplicationsQuery,
  MoveApplicationInput,
} from "@/schemas/application";
import {
  createApplication,
  createStatusHistory,
  deleteOwnedApplication,
  findApplicationDetail,
  findApplicationsPage,
  findBoardApplications,
  findColumnPositions,
  findOwnedApplication,
  setPositions,
  updateApplication,
  type ApplicationDetail,
  type ApplicationSummary,
  type OwnedApplication,
} from "@/server/repositories/application-repository";
import type { DbClient } from "@/server/repositories/db-client";
import { resolveCompany } from "./company-service";
import { syncFollowUpReminder } from "./reminder-service";

const NOT_FOUND = "Application not found.";

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** "YYYY-MM-DD" → Date at UTC midnight (calendar dates carry no time zone). */
function toDate(value: string | null): Date | null {
  return value === null ? null : new Date(`${value}T00:00:00.000Z`);
}

function todayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/**
 * Leaving the wishlist means the user applied: if no date was given, today is recorded,
 * so "time to first response" statistics always have a starting point.
 */
function resolveAppliedAt(status: ApplicationStatus, appliedAt: Date | null): Date | null {
  if (appliedAt === null && status !== "WISHLIST") return todayUtc();
  return appliedAt;
}

async function endOfColumn(client: DbClient, userId: string, status: ApplicationStatus) {
  const column = await findColumnPositions(client, userId, status);
  return positionAtEnd(column.map((row) => row.position));
}

/** Writes the status change and its history row. Must run inside the caller's transaction. */
async function recordStatusChange(
  tx: DbClient,
  application: OwnedApplication,
  toStatus: ApplicationStatus,
): Promise<void> {
  await createStatusHistory(tx, {
    applicationId: application.id,
    fromStatus: application.status,
    toStatus,
  });
}

// ─── Queries ──────────────────────────────────────────────────────────────────

export function getBoard(userId: string): Promise<ApplicationSummary[]> {
  return findBoardApplications(db, userId);
}

export async function getApplicationDetail(
  userId: string,
  id: string,
): Promise<Result<ApplicationDetail>> {
  const application = await findApplicationDetail(db, userId, id);
  return application ? ok(application) : fail("NOT_FOUND", NOT_FOUND);
}

export async function listApplications(
  userId: string,
  query: ListApplicationsQuery,
): Promise<Paginated<ApplicationSummary>> {
  const { items, total } = await findApplicationsPage(db, userId, query);
  return paginate(items, total, query.page, query.pageSize);
}

// ─── Commands ─────────────────────────────────────────────────────────────────

export function createApplicationForUser(
  userId: string,
  input: ApplicationInput,
): Promise<Result<{ id: string }>> {
  return db.$transaction(async (tx) => {
    const company = await resolveCompany(tx, userId, input.companyName);
    const { companyName: _companyName, appliedAt, ...fields } = input;
    const resolvedAppliedAt = resolveAppliedAt(input.status, toDate(appliedAt));

    const created = await createApplication(tx, {
      ...fields,
      userId,
      companyId: company.id,
      appliedAt: resolvedAppliedAt,
      position: await endOfColumn(tx, userId, input.status),
    });
    // The first history row has no fromStatus: it marks when the application entered the board.
    await createStatusHistory(tx, {
      applicationId: created.id,
      fromStatus: null,
      toStatus: input.status,
    });
    await syncFollowUpReminder(tx, userId, {
      id: created.id,
      status: input.status,
      appliedAt: resolvedAppliedAt,
    });
    return ok(created);
  });
}

/** Partial update: only the fields present in `patch` change (edit form sends them all). */
export function updateApplicationForUser(
  userId: string,
  id: string,
  patch: ApplicationPatch,
): Promise<Result<{ id: string }>> {
  return db.$transaction(async (tx) => {
    const current = await findOwnedApplication(tx, userId, id);
    if (!current) return fail("NOT_FOUND", NOT_FOUND);

    // The schema checks min <= max only within the patch; a PATCH that sends just one bound
    // must also be checked against the bound already stored.
    const salaryMin = patch.salaryMin !== undefined ? patch.salaryMin : current.salaryMin;
    const salaryMax = patch.salaryMax !== undefined ? patch.salaryMax : current.salaryMax;
    if (salaryMin != null && salaryMax != null && salaryMin > salaryMax) {
      const message = "Maximum must be greater than or equal to minimum.";
      return fail("VALIDATION_ERROR", message, {
        [patch.salaryMax !== undefined ? "salaryMax" : "salaryMin"]: [message],
      });
    }

    const { companyName, appliedAt, status, ...fields } = patch;
    const statusChanged = status !== undefined && status !== current.status;
    const nextStatus = status ?? current.status;
    const requestedAppliedAt = appliedAt !== undefined ? toDate(appliedAt) : current.appliedAt;
    const nextAppliedAt = statusChanged
      ? resolveAppliedAt(nextStatus, requestedAppliedAt)
      : requestedAppliedAt;
    const appliedAtChanged = nextAppliedAt?.getTime() !== current.appliedAt?.getTime();

    await updateApplication(tx, id, {
      ...fields,
      ...(companyName !== undefined
        ? { companyId: (await resolveCompany(tx, userId, companyName)).id }
        : {}),
      ...(appliedAtChanged ? { appliedAt: nextAppliedAt } : {}),
      // A status change from the form sends the card to the end of its new column.
      ...(statusChanged
        ? { status: nextStatus, position: await endOfColumn(tx, userId, nextStatus) }
        : {}),
    });

    if (statusChanged) await recordStatusChange(tx, current, nextStatus);
    if (statusChanged || appliedAtChanged) {
      await syncFollowUpReminder(tx, userId, { id, status: nextStatus, appliedAt: nextAppliedAt });
    }
    return ok({ id });
  });
}

/**
 * Drag & drop. The client sends the target column and index; the server recomputes the
 * position from the current database state, so a stale or tampered client cannot corrupt
 * the ordering. Status change, position and history are written atomically.
 */
export function moveApplicationForUser(
  userId: string,
  input: MoveApplicationInput,
): Promise<Result> {
  return db.$transaction(async (tx) => {
    const current = await findOwnedApplication(tx, userId, input.id);
    if (!current) return fail("NOT_FOUND", NOT_FOUND);

    const column = await findColumnPositions(tx, userId, input.toStatus, current.id);
    let position = positionAtIndex(
      column.map((row) => row.position),
      input.toIndex,
    );

    if (position === null) {
      // Out of precision between the two neighbours: renumber the column, then insert.
      const evenlySpaced = rebalancedPositions(column.length);
      await setPositions(
        tx,
        column.map((row, i) => ({ id: row.id, position: evenlySpaced[i] ?? row.position })),
      );
      position = positionAtIndex(evenlySpaced, input.toIndex);
      if (position === null) throw new Error("Could not compute a position after rebalancing.");
    }

    const statusChanged = input.toStatus !== current.status;
    const appliedAt = resolveAppliedAt(input.toStatus, current.appliedAt);
    await updateApplication(tx, current.id, {
      position,
      ...(statusChanged ? { status: input.toStatus, appliedAt } : {}),
    });

    if (statusChanged) {
      await recordStatusChange(tx, current, input.toStatus);
      await syncFollowUpReminder(tx, userId, { id: current.id, status: input.toStatus, appliedAt });
    }
    return ok();
  });
}

export async function deleteApplicationForUser(userId: string, id: string): Promise<Result> {
  // History, notes, analyses and reminders go with it (ON DELETE CASCADE).
  const deleted = await deleteOwnedApplication(db, userId, id);
  return deleted ? ok() : fail("NOT_FOUND", NOT_FOUND);
}
