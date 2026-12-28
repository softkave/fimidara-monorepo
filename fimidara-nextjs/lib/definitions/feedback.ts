import { z } from "zod";

export const kFeedbackConstants = {
  maxTitleLength: 200,
  maxDescriptionLength: 10_000,
};

export const submitFeedbackSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title is required")
    .max(kFeedbackConstants.maxTitleLength, {
      message: `${kFeedbackConstants.maxTitleLength} max chars`,
    }),
  description: z
    .string()
    .trim()
    .max(kFeedbackConstants.maxDescriptionLength, {
      message: `${kFeedbackConstants.maxDescriptionLength} max chars`,
    })
    .optional(),
});

export type SubmitFeedbackParams = z.infer<typeof submitFeedbackSchema>;

export interface SubmitFeedbackResult {
  choreId: string;
}
