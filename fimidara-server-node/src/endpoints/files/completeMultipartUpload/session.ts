import {kIjxUtils} from '../../../contexts/ijx/injectables.js';
import type {File} from '../../../definitions/file.js';
import {InvalidStateError} from '../../errors.js';

type Upload = Pick<File, 'clientMultipartId' | 'internalMultipartId'>;

export function assertActiveUpload(
  file: Upload | null,
  clientMultipartId: string | null | undefined,
  internalMultipartId: string | null | undefined
): asserts file is {clientMultipartId: string; internalMultipartId: string} {
  if (
    !clientMultipartId ||
    !internalMultipartId ||
    file?.clientMultipartId !== clientMultipartId ||
    file.internalMultipartId !== internalMultipartId
  ) {
    throw new InvalidStateError(
      'Multipart upload is no longer active or does not match this request.'
    );
  }
}

// Serialize finalization and abort across workers. Recheck identity inside the lock.
export function withUploadLock<T>(
  fileId: string,
  fn: (signal: AbortSignal) => Promise<T>
) {
  return kIjxUtils.redlock().using('multipart-finalize:' + fileId, 30000, fn);
}
