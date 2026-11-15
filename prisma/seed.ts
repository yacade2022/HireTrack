/**
 * Seeds the demo account used by the "Try the demo" button.
 * Idempotent: the demo user is deleted (cascading to all its data) and recreated on every run.
 * Dates are relative to "now" so the demo always looks like an active, recent job search.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  PrismaClient,
  type ApplicationStatus,
  type RemoteType,
} from "../src/generated/prisma/client";
import { DEMO_EMAIL, DEMO_PASSWORD } from "../src/lib/demo";
import { hashPassword } from "../src/lib/password";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set. Copy .env.example to .env first.");
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

const DAY_MS = 24 * 60 * 60 * 1000;
const daysAgo = (days: number): Date => new Date(Date.now() - days * DAY_MS);

const DEMO_RESUME = `Alex Martin, Full-Stack Developer (4 years)
Skills: TypeScript, React, Next.js, Node.js, PostgreSQL, Prisma, Tailwind CSS, Docker, AWS (Lambda, S3), REST & GraphQL APIs, Vitest, Playwright, CI/CD with GitHub Actions.
Experience:
- Full-Stack Developer, Lumen Health (2023-present): built a patient scheduling platform in Next.js and PostgreSQL used by 40 clinics; cut page load time by 45%.
- Front-End Developer, Cartwheel Agency (2021-2023): delivered 12 e-commerce sites in React; introduced component testing and a shared design system.
Education: BSc Computer Science.
Languages: English (fluent), French (native).`;

type CompanySeed = { name: string; website: string; location: string };

const COMPANIES: readonly CompanySeed[] = [
  { name: "Doctolib", website: "https://www.doctolib.fr", location: "Paris, France" },
  { name: "Qonto", website: "https://qonto.com", location: "Paris, France" },
  { name: "Alan", website: "https://alan.com", location: "Paris, France" },
  { name: "Back Market", website: "https://www.backmarket.com", location: "Paris, France" },
  { name: "Mirakl", website: "https://www.mirakl.com", location: "Bordeaux, France" },
  { name: "Contentsquare", website: "https://contentsquare.com", location: "Paris, France" },
  { name: "Swile", website: "https://www.swile.co", location: "Montpellier, France" },
  { name: "Vercel", website: "https://vercel.com", location: "Remote" },
  { name: "Datadog", website: "https://www.datadoghq.com", location: "Paris, France" },
  { name: "Spendesk", website: "https://www.spendesk.com", location: "Paris, France" },
  { name: "Pennylane", website: "https://www.pennylane.com", location: "Paris, France" },
  { name: "Algolia", website: "https://www.algolia.com", location: "Paris, France" },
];

type ApplicationSeed = {
  company: string;
  jobTitle: string;
  remote: RemoteType;
  salary?: [number, number];
  /** Days ago the card was created (added to the wishlist). */
  createdDaysAgo: number;
  /** Successive statuses after WISHLIST, each with the number of days ago it happened. */
  path: ReadonlyArray<[ApplicationStatus, number]>;
  notes?: readonly string[];
};

const APPLICATIONS: readonly ApplicationSeed[] = [
  {
    company: "Doctolib",
    jobTitle: "Senior Full-Stack Engineer",
    remote: "HYBRID",
    salary: [60000, 72000],
    createdDaysAgo: 45,
    path: [
      ["APPLIED", 42],
      ["INTERVIEW", 33],
      ["OFFER", 6],
    ],
    notes: [
      "Recruiter call went well, team uses Ruby + React.",
      "Offer received: 68k + BSPCE. Answer expected by Friday.",
    ],
  },
  {
    company: "Qonto",
    jobTitle: "Full-Stack Developer (TypeScript)",
    remote: "HYBRID",
    salary: [55000, 65000],
    createdDaysAgo: 38,
    path: [
      ["APPLIED", 36],
      ["INTERVIEW", 25],
    ],
    notes: [
      "Technical test: build a small expense API in 4h.",
      "Second interview scheduled with the engineering manager.",
    ],
  },
  {
    company: "Alan",
    jobTitle: "Software Engineer, Product",
    remote: "REMOTE",
    salary: [58000, 70000],
    createdDaysAgo: 40,
    path: [
      ["APPLIED", 39],
      ["REJECTED", 28],
    ],
    notes: ["Rejected after the system design round. Feedback: go deeper on caching."],
  },
  {
    company: "Back Market",
    jobTitle: "Front-End Engineer",
    remote: "HYBRID",
    salary: [50000, 60000],
    createdDaysAgo: 35,
    path: [
      ["APPLIED", 34],
      ["GHOSTED", 5],
    ],
  },
  {
    company: "Mirakl",
    jobTitle: "Full-Stack Engineer, Marketplace",
    remote: "ONSITE",
    salary: [52000, 62000],
    createdDaysAgo: 30,
    path: [
      ["APPLIED", 29],
      ["INTERVIEW", 20],
      ["REJECTED", 12],
    ],
  },
  {
    company: "Contentsquare",
    jobTitle: "Software Engineer, Data Visualisation",
    remote: "HYBRID",
    salary: [55000, 68000],
    createdDaysAgo: 26,
    path: [
      ["APPLIED", 24],
      ["INTERVIEW", 14],
    ],
    notes: ["Loved the team. Next step: pair-programming session on a D3 chart."],
  },
  {
    company: "Swile",
    jobTitle: "React Developer",
    remote: "REMOTE",
    salary: [48000, 56000],
    createdDaysAgo: 22,
    path: [["APPLIED", 21]],
  },
  {
    company: "Vercel",
    jobTitle: "Software Engineer, Next.js",
    remote: "REMOTE",
    createdDaysAgo: 20,
    path: [["APPLIED", 18]],
    notes: ["Long shot, but the role matches my Next.js experience perfectly."],
  },
  {
    company: "Datadog",
    jobTitle: "Full-Stack Engineer, Dashboards",
    remote: "HYBRID",
    salary: [62000, 78000],
    createdDaysAgo: 18,
    path: [
      ["APPLIED", 15],
      ["INTERVIEW", 8],
    ],
  },
  {
    company: "Spendesk",
    jobTitle: "Product Engineer",
    remote: "HYBRID",
    salary: [54000, 64000],
    createdDaysAgo: 14,
    path: [["APPLIED", 12]],
  },
  {
    company: "Pennylane",
    jobTitle: "Full-Stack Developer, Accounting Platform",
    remote: "HYBRID",
    salary: [52000, 63000],
    createdDaysAgo: 12,
    path: [
      ["APPLIED", 9],
      ["REJECTED", 3],
    ],
  },
  {
    company: "Algolia",
    jobTitle: "Front-End Engineer, InstantSearch",
    remote: "REMOTE",
    salary: [55000, 66000],
    createdDaysAgo: 9,
    path: [["APPLIED", 4]],
  },
  {
    company: "Qonto",
    jobTitle: "Senior Front-End Engineer",
    remote: "HYBRID",
    createdDaysAgo: 5,
    path: [],
    notes: ["Wait for the answer on the full-stack role before applying."],
  },
  {
    company: "Doctolib",
    jobTitle: "Platform Engineer",
    remote: "ONSITE",
    createdDaysAgo: 3,
    path: [],
  },
  {
    company: "Datadog",
    jobTitle: "Software Engineer, Synthetics",
    remote: "REMOTE",
    createdDaysAgo: 1,
    path: [],
  },
];

const FOLLOW_UP_AFTER_DAYS = 7;

async function main(): Promise<void> {
  await db.user.deleteMany({ where: { email: DEMO_EMAIL } });

  const user = await db.user.create({
    data: {
      name: "Alex Martin (demo)",
      email: DEMO_EMAIL,
      emailVerified: new Date(),
      passwordHash: await hashPassword(DEMO_PASSWORD),
      resumeText: DEMO_RESUME,
    },
  });

  const companyIds = new Map<string, string>();
  for (const company of COMPANIES) {
    const created = await db.company.create({ data: { ...company, userId: user.id } });
    companyIds.set(company.name, created.id);
  }

  // Next free position per Kanban column, so cards are ordered within each status.
  const nextPosition = new Map<ApplicationStatus, number>();

  for (const app of APPLICATIONS) {
    const companyId = companyIds.get(app.company);
    if (!companyId) throw new Error(`Unknown company in seed data: ${app.company}`);

    const history: Array<{
      fromStatus: ApplicationStatus | null;
      toStatus: ApplicationStatus;
      changedAt: Date;
    }> = [{ fromStatus: null, toStatus: "WISHLIST", changedAt: daysAgo(app.createdDaysAgo) }];
    for (const [toStatus, days] of app.path) {
      const previous = history.at(-1);
      history.push({ fromStatus: previous?.toStatus ?? null, toStatus, changedAt: daysAgo(days) });
    }

    const current = history.at(-1);
    if (!current) throw new Error("History cannot be empty");
    const status = current.toStatus;
    const appliedAt = history.find((entry) => entry.toStatus === "APPLIED")?.changedAt ?? null;

    const position = (nextPosition.get(status) ?? 0) + 1000;
    nextPosition.set(status, position);

    const application = await db.application.create({
      data: {
        userId: user.id,
        companyId,
        jobTitle: app.jobTitle,
        jobUrl: `${COMPANIES.find((c) => c.name === app.company)?.website ?? ""}/careers`,
        jobDescription: `We are looking for a ${app.jobTitle} to join our team. You will work with TypeScript, React and PostgreSQL, own features end to end, and collaborate closely with product and design.`,
        status,
        salaryMin: app.salary?.[0] ?? null,
        salaryMax: app.salary?.[1] ?? null,
        location: COMPANIES.find((c) => c.name === app.company)?.location ?? null,
        remote: app.remote,
        appliedAt,
        position,
        createdAt: daysAgo(app.createdDaysAgo),
        updatedAt: current.changedAt,
        statusHistory: { create: history },
        notes: app.notes ? { create: app.notes.map((content) => ({ content })) } : undefined,
      },
    });

    // Applications still waiting in APPLIED get a follow-up reminder 7 days after applying.
    if (status === "APPLIED" && appliedAt) {
      const dueAt = new Date(appliedAt.getTime() + FOLLOW_UP_AFTER_DAYS * DAY_MS);
      await db.reminder.create({
        data: {
          applicationId: application.id,
          dueAt,
          sentAt: dueAt < new Date() ? dueAt : null,
        },
      });
    }
  }

  console.log(
    `✅ Seeded ${DEMO_EMAIL} with ${COMPANIES.length} companies and ${APPLICATIONS.length} applications.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error("❌ Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
