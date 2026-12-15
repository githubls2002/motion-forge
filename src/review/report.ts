import { z } from "zod";

export const ReviewReportSchema = z.object({
  schemaVersion: z.literal(1),
  projectId: z.string().min(1),
  reviewedAt: z.string().datetime({ offset: true }),
  verdict: z.enum(["pass", "revise", "blocked"]),
  summary: z.string().trim().min(1).max(600),
  findings: z
    .array(
      z.object({
        id: z.string().min(1),
        timecode: z.string().regex(/^\d{2}:\d{2}\.\d{3}$/),
        frame: z.number().int().nonnegative(),
        severity: z.enum(["note", "minor", "major", "blocker"]),
        category: z.enum([
          "story",
          "continuity",
          "motion",
          "type",
          "audio",
          "product",
          "safety",
        ]),
        observation: z.string().trim().min(1).max(420),
        recommendation: z.string().trim().min(1).max(420),
      }),
    )
    .max(100),
  checks: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1).max(120),
        status: z.enum(["pass", "issue", "unverified"]),
        evidence: z.string().trim().max(420),
      }),
    )
    .max(40),
});

export type ReviewReport = z.infer<typeof ReviewReportSchema>;
