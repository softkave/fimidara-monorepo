import { OwnServerError } from "@/lib/common/error.ts";
import {
  submitFeedbackSchema,
  SubmitFeedbackResult,
} from "@/lib/definitions/feedback.ts";
import { getRequestUser } from "@/lib/server/getRequestUser.ts";
import { wrapRoute } from "@/lib/server/wrapRoute.ts";
import { createChoreBuddyChore } from "@/lib/serverHelpers/chorebuddy/createChoreBuddyChore.ts";
import { randomUUID } from "crypto";
import { NextRequest } from "next/server";

export const POST = wrapRoute(
  async (request: NextRequest): Promise<SubmitFeedbackResult> => {
    const user = await getRequestUser(request);
    if (!user) {
      throw new OwnServerError("Sign in to send feedback", 401);
    }

    const body = await request.json().catch(() => {
      throw new OwnServerError("Invalid request body", 400);
    });
    const parsed = submitFeedbackSchema.safeParse(body);
    if (!parsed.success) {
      throw new OwnServerError(
        parsed.error.issues[0]?.message ?? "Invalid feedback",
        400,
      );
    }

    const name = [user.firstName, user.lastName].filter(Boolean).join(" ");
    const submitter = [name, user.email].filter(Boolean).join(" · ");
    const chore = await createChoreBuddyChore({
      title: parsed.data.title,
      description: [
        `Submitted by ${submitter}`,
        `userId: ${user.resourceId}`,
        parsed.data.description,
      ]
        .filter(Boolean)
        .join("\n\n"),
      externalId: `fimidara-feedback-${user.resourceId}-${randomUUID()}`,
    });

    return { choreId: chore.id };
  },
);
