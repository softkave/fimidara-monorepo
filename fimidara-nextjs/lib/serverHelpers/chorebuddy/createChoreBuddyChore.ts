import "server-only";

const CHOREBUDDY_API_BASE = "https://chorebuddy.fimidara.com";

export class ChoreBuddyError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message);
    this.name = "ChoreBuddyError";
  }
}

export async function createChoreBuddyChore(params: {
  title: string;
  description?: string;
  externalId: string;
}): Promise<{ id: string }> {
  const token = process.env.CHOREBUDDY_API_TOKEN?.trim();
  const listId = process.env.CHOREBUDDY_LIST_ID?.trim();
  if (!token || !listId) throw new ChoreBuddyError("Feedback is not configured", 503);

  const response = await fetch(`${CHOREBUDDY_API_BASE}/api/v1/lists/${encodeURIComponent(listId)}/chores`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      title: params.title,
      description: params.description,
      tagNames: ["feedback"],
      externalId: params.externalId,
    }),
  });

  if (response.status === 401) throw new ChoreBuddyError("ChoreBuddy authentication failed", 401);
  if (response.status === 403) throw new ChoreBuddyError("ChoreBuddy key cannot create chores on this list", 403);
  if (response.status === 409) throw new ChoreBuddyError("This feedback was already submitted", 409);
  if (response.status === 429) throw new ChoreBuddyError("Too many feedback submissions. Try again later.", 429);
  if (!response.ok) throw new ChoreBuddyError(`ChoreBuddy request failed (${response.status})`);

  const chore = (await response.json()) as { id?: string };
  if (!chore.id) throw new ChoreBuddyError("ChoreBuddy returned an invalid response");
  return { id: chore.id };
}
