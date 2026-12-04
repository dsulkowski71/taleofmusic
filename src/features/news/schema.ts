import { z } from "zod";

/** What the editor fills in for a news article. */
export const newsFormSchema = z.object({
  title: z.string().trim().min(5, "Write a title (at least 5 characters).").max(200),
  slug: z
    .string()
    .trim()
    .max(160)
    .regex(/^[a-z0-9-]*$/, "Use lower-case letters, numbers and hyphens in the address.")
    .default(""),
  lead: z.string().trim().min(20, "Write a lead of at least 20 characters.").max(400),
  body: z.string().trim().min(50, "Write the article (at least 50 characters).").max(40_000),
  coverImageUrl: z
    .string()
    .trim()
    .max(1000)
    .refine(
      (value) => value === "" || /^(?:https:\/\/\S+|\/media\/[\w.-]+)$/.test(value),
      "Use an https:// image link or upload a picture.",
    )
    .default(""),
  coverAlt: z.string().trim().max(200).default(""),
  authorName: z.string().trim().max(80).default(""),
});

export type NewsForm = z.infer<typeof newsFormSchema>;
