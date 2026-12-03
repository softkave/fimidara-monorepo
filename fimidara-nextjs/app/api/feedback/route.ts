import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { ChoreBuddyError, createChoreBuddyChore } from "@/lib/serverHelpers/chorebuddy/createChoreBuddyChore";

const feedbackSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  description: z.string().trim().max(10_000).optional(),
});

export async function POST(request: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ message: "Sign in to send feedback" }, { status: 401 });
    }
    const input = feedbackSchema.parse(await request.json());
    const user = session.user as typeof session.user & { id?: string };
    const submitter = [user.name, user.email].filter(Boolean).join(" · ");
    const chore = await createChoreBuddyChore({
      title: input.title,
      description: [
        submitter ? `Submitted by ${submitter}` : undefined,
        user.id ? `userId: ${user.id}` : undefined,
        input.description,
      ].filter(Boolean).join("\n\n"),
      externalId: `fimidara-feedback-${randomUUID()}`,
    });
    return NextResponse.json({ choreId: chore.id }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ message: error.issues[0]?.message ?? "Invalid feedback" }, { status: 400 });
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json({ message: "Invalid request body" }, { status: 400 });
    }
    if (error instanceof ChoreBuddyError) {
      return NextResponse.json({ message: error.message }, { status: error.status });
    }
    return NextResponse.json({ message: "Could not send feedback" }, { status: 502 });
  }
}
