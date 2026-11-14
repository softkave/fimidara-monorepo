"use client";

import { Progress } from "../ui/progress.tsx";
import { Button } from "@/components/ui/button.tsx";
import { KeyValueDynamicKeys } from "@/lib/hooks/kvStore.ts";
import {
  clearTransferProgressEntry,
  useTransferProgress,
} from "@/lib/hooks/useTransferProgress";
import { kAppWorkspacePaths } from "@/lib/definitions/paths/workspace.ts";
import { add, formatDistanceToNow } from "date-fns";
import { identity, uniqBy } from "lodash-es";
import { CheckCircle2, Dot, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import pb from "pretty-bytes";
import { useState } from "react";
import FormError from "./form/FormError";
import ItemList from "./list/ItemList";

export interface ITransferProgressProps {
  identifier?: string;
  progressKey: string;
  onDismiss?: (identifier: string) => void;
}

export interface ITransferProgressListProps {
  identifiers?: string[];
  progressKeys?: string[];
  onDismiss?: (identifier: string) => void;
}

export function TransferProgress(props: ITransferProgressProps) {
  const { identifier, progressKey, onDismiss } = props;
  const progressHook = useTransferProgress(identifier, progressKey);
  const progress = progressHook.progress;
  const [retrying, setRetrying] = useState(false);

  if (!progress && !progressHook.error) {
    return null;
  }

  const isComplete = progress?.status === "complete";
  const isFailed = Boolean(progressHook.error) || progress?.status === "error";
  const elapsedMs = progress?.startMs ? Date.now() - progress.startMs : 0;
  const elapsedSeconds = elapsedMs ? elapsedMs / 1000 : 0;
  const loaded = progress?.sizeCompleted ?? 0;
  const rate = loaded && elapsedSeconds ? loaded / elapsedSeconds : 0;
  const total = progress?.totalSize ?? 0;
  const estimatedTime = total && rate ? total / rate : undefined;
  const percent = progress?.percentComplete ?? 0;
  const fileHref =
    progress?.fileId && progress?.workspaceId
      ? kAppWorkspacePaths.file(progress.workspaceId, progress.fileId)
      : undefined;

  const dismiss = () => {
    if (!identifier) {
      return;
    }
    if (onDismiss) {
      onDismiss(identifier);
      return;
    }
    clearTransferProgressEntry(identifier);
  };

  const handleRetry = async () => {
    if (!progressHook.retry || retrying) {
      return;
    }
    setRetrying(true);
    try {
      await progressHook.retry();
    } catch {
      // Error is already recorded via setOpError in the upload path.
    } finally {
      setRetrying(false);
    }
  };

  if (isComplete) {
    return (
      <div className="space-y-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 text-secondary">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600" />
              <span className="break-words">{identifier}</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 text-sm text-secondary">
              <span>Upload complete</span>
              {fileHref ? (
                <>
                  <span aria-hidden className="text-base leading-none font-bold">
                    ·
                  </span>
                  <Link
                    href={fileHref}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    Open file
                  </Link>
                </>
              ) : null}
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="shrink-0"
            title="Dismiss"
            onClick={dismiss}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <div className="flex items-start justify-between gap-2">
        <span className="text-secondary break-words min-w-0">{identifier}</span>
        {isFailed ? (
          <div className="flex shrink-0 items-center gap-1">
            {progressHook.retry ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                title="Retry upload"
                loading={retrying}
                onClick={handleRetry}
              >
                {retrying ? null : <RotateCcw className="h-3.5 w-3.5" />}
                Retry
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              title="Dismiss"
              onClick={dismiss}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ) : null}
      </div>
      <Progress value={percent} />
      <div className="space-x-2">
        <span className="text-secondary">
          {pb(loaded)} of {pb(total)}
        </span>
        <Dot className="h-4 w-4 inline text-secondary" />
        <span className="text-secondary">{pb(rate)}/s</span>
        <Dot className="h-4 w-4 inline text-secondary" />
        <span className="text-secondary">
          {estimatedTime
            ? formatDistanceToNow(add(new Date(), { seconds: estimatedTime }))
            : "Estimated time unknown"}
        </span>
      </div>
      {progressHook.error ? (
        <FormError visible enrich error={progressHook.error as any} />
      ) : null}
    </div>
  );
}

interface TransferId {
  key: string;
  identifier?: string;
}

export function TransferProgressList(props: ITransferProgressListProps) {
  const { identifiers, progressKeys, onDismiss } = props;
  const fromIds = identifiers?.map(
    (identifier): TransferId => ({
      identifier,
      key: KeyValueDynamicKeys.getTransferProgress(identifier),
    })
  );
  const fromKeys = progressKeys?.map(
    (key): TransferId => ({
      key,
      identifier: KeyValueDynamicKeys.getTransferProgressIdentifier(key),
    })
  );
  const itemList = uniqBy(
    ([] as Array<TransferId>).concat(fromIds || [], fromKeys || []),
    (item) => item.identifier + item.key
  );

  return (
    <ItemList
      bordered={false}
      items={itemList}
      renderItem={(item) => {
        return (
          <TransferProgress
            key={item.key}
            identifier={item.identifier}
            progressKey={item.key}
            onDismiss={onDismiss}
          />
        );
      }}
      getId={identity}
      space="sm"
      emptyMessage="No files are being uploaded"
    />
  );
}
