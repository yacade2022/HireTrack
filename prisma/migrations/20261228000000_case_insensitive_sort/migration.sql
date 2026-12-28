-- Sort names and titles alphabetically whatever their case ("Alpha", "beta", "Gamma").
-- The default order depends on the server's locale: on Alpine images it compares bytes, which
-- puts every uppercase letter before the lowercase ones. An explicit ICU collation gives the
-- same order everywhere. It is deterministic, so equality and unique constraints are unchanged.
ALTER TABLE "Company" ALTER COLUMN "name" SET DATA TYPE TEXT COLLATE "und-x-icu";
ALTER TABLE "Application" ALTER COLUMN "jobTitle" SET DATA TYPE TEXT COLLATE "und-x-icu";
