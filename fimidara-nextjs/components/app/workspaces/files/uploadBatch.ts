import type { SingleFileFormValue } from "./types";

type Entry = SingleFileFormValue;

export function currentRow(rows: Entry[], entry: Entry) {
  return rows.findIndex(
    (row) =>
      row.__localId === entry.__localId &&
      row.file === entry.file &&
      row.name === entry.name
  );
}

// A submit and a retry from the global progress drawer may overlap.
export class UploadBatch {
  private active = new Map<string, Promise<void>>();

  get busy() {
    return this.active.size > 0;
  }

  async run(
    rows: Entry[],
    upload: (entry: Entry) => Promise<void>,
    replacing = false
  ) {
    const pending = rows.filter(
      (row) => row.file && (replacing || !row.resourceId)
    );
    const results = await Promise.allSettled(
      pending.map((row) => {
        const id = row.__localId;
        const existing = this.active.get(id);
        if (existing) return existing;
        const task = Promise.resolve()
          .then(() => upload(row))
          .finally(() => {
            this.active.delete(id);
          });
        this.active.set(id, task);
        return task;
      })
    );
    return pending.filter((_, i) => results[i].status === "rejected");
  }
}
