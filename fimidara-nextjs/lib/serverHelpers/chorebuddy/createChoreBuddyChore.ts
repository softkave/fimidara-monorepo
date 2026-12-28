import { OwnServerError } from "@/lib/common/error.ts";
import { fimidxConsoleLogger } from "@/lib/common/logger/fimidx-console-logger.ts";

const CHOREBUDDY_API_BASE = "https://chorebuddy.fimidara.com";
const kRequestTimeoutMs = 15_000;
const kUnavailableMessage = "Could not send feedback. Please try again later.";

export async function createChoreBuddyChore(params: {
  title: string;
  description?: string;
  externalId: string;
}): Promise<{ id: string }> {
  const token = process.env.CHOREBUDDY_API_TOKEN?.trim();
  const listId = process.env.CHOREBUDDY_LIST_ID?.trim();
  if (!token || !listId) {
    throw new OwnServerError("Feedback is not configured", 503);
  }

  let response: Response;
  try {
    response = await fetch(
      `${CHOREBUDDY_API_BASE}/api/v1/lists/${encodeURIComponent(listId)}/chores`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: params.title,
          description: params.description,
          tagNames: ["feedback"],
          externalId: params.externalId,
        }),
        signal: AbortSignal.timeout(kRequestTimeoutMs),
      },
    );
  } catch (error) {
    fimidxConsoleLogger.error(error);
    throw new OwnServerError(kUnavailableMessage, 502);
  }

  if (response.status === 429) {
    throw new OwnServerError(
      "Too many feedback submissions. Try again later.",
      429,
    );
  }

  if (!response.ok) {
    fimidxConsoleLogger.error(
      new Error(`ChoreBuddy request failed (${response.status})`),
    );
    throw new OwnServerError(kUnavailableMessage, 502);
  }

  const chore = (await response.json().catch(() => null)) as {
    id?: string;
  } | null;
  if (!chore?.id) {
    fimidxConsoleLogger.error(
      new Error("ChoreBuddy returned an invalid response"),
    );
    throw new OwnServerError(kUnavailableMessage, 502);
  }

  return { id: chore.id };
}
