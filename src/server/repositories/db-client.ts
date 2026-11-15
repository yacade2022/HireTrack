import "server-only";
import type { Prisma } from "@/generated/prisma/client";

/**
 * Repositories take a client as first argument so a service can run several of them inside
 * one `db.$transaction(async (tx) => …)`. The root client is also a valid TransactionClient,
 * so outside transactions callers simply pass `db`.
 */
export type DbClient = Prisma.TransactionClient;
