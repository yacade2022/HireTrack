/**
 * Prisma turns `contains` into `ILIKE '%' || value || '%'`, and `equals` with
 * `mode: "insensitive"` into `ILIKE value`, without escaping the value. A search for "100%"
 * would then also match "1000", and the company "Acme_Labs" would be "found" as "AcmeXLabs".
 * Escaping the LIKE metacharacters (backslash is PostgreSQL's default escape character)
 * makes the user's text match literally.
 */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}
