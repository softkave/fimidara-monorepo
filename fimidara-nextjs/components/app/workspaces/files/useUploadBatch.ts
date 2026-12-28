import { uploadWorkspaceFile } from "@/lib/hooks/mutationHooks";
import { useTransferProgressHandler } from "@/lib/hooks/useTransferProgress";
import { useState } from "react";
import type { SingleFileFormValue as Entry } from "./types";
import { currentRow, UploadBatch } from "./uploadBatch";
import { uploadEntries } from "./validation";

interface BatchOptions {
  workspaceId: string;
  replaceId?: string;
  getRows: () => Entry[];
  getPath: (entry: Entry) => string;
  onSuccess: (index: number, resourceId: string) => void;
}

export function useUploadBatch(options: BatchOptions) {
  const { getRows, getPath, workspaceId, replaceId, onSuccess } = options;
  const progress = useTransferProgressHandler();
  const [batch] = useState(() => new UploadBatch());
  const [uploading, setUploading] = useState(false);
  const [failures, setFailures] = useState<Entry[]>([]);

  async function upload(entry: Entry) {
    const file = entry.file!;
    const filepath = getPath(entry);
    const totalSize = file.size;
    progress.resetForRetry(filepath, totalSize);
    try {
      const result = await uploadWorkspaceFile({
        ...(replaceId ? { fileId: replaceId } : { filepath }),
        data: file,
        size: totalSize,
        description: entry.description || undefined,
        mimetype: entry.mimetype,
        encoding: entry.encoding,
        clientMultipartId: file.name,
        afterPart: progress.getProgressHandler({
          identifier: filepath,
          totalSize,
        }),
        resume: true,
        firePartEventsForResumedParts: true,
      });
      const fileId = result.file.resourceId;
      progress.markComplete(filepath, { fileId, workspaceId, totalSize });
      const index = currentRow(getRows(), entry);
      if (index !== -1 && getPath(entry) === filepath) onSuccess(index, fileId);
    } catch (error) {
      progress.registerRetry(filepath, async () => {
        const rows = getRows();
        const row = rows[currentRow(rows, entry)];
        if (
          !row ||
          getPath(row) !== filepath ||
          (!replaceId && row.resourceId)
        ) {
          progress.clearProgress(filepath);
          return;
        }
        if (!uploadEntries.safeParse(rows).success) {
          progress.setOpError(
            filepath,
            new Error("Resolve the file name errors before retrying.")
          );
          return;
        }
        await run([row]);
      });
      progress.setOpError(filepath, error);
      throw error;
    }
  }

  async function run(rows: Entry[]) {
    setUploading(true);
    try {
      const failed = await batch.run(rows, upload, !!replaceId);
      const attempted = new Set(rows.map((row) => row.__localId));
      setFailures((previous) =>
        previous.filter((row) => !attempted.has(row.__localId)).concat(failed)
      );
      return failed.length === 0;
    } finally {
      setUploading(batch.busy);
    }
  }

  const rows = getRows();
  const failed = failures.filter((entry) => {
    const row = rows[currentRow(rows, entry)];
    return row && (replaceId || !row.resourceId);
  }).length;
  const uploaded = rows.filter((row) => row.resourceId && !replaceId).length;
  const summary =
    !uploading && (uploaded || failed)
      ? `${uploaded} uploaded, ${failed} failed`
      : undefined;
  return { run, uploading, failed, summary, progress };
}
