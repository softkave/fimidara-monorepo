import {compact} from 'lodash-es';
import {Readable} from 'stream';
import {
  FilePersistenceGetFileParams,
  FilePersistenceProvider,
} from '../../../contexts/file/types.js';
import {kIjxUtils} from '../../../contexts/ijx/injectables.js';
import {File} from '../../../definitions/file.js';
import {getBackendConfigsWithIdList} from '../../fileBackends/configUtils.js';
import {
  getResolvedMountEntries,
  initBackendProvidersForMounts,
  resolveMountsForFolder,
} from '../../fileBackends/mountUtils.js';
import {stringifyFilenamepath} from '../utils.js';
import {Range} from './utils.js';

interface ViableBackend {
  entry: Awaited<ReturnType<typeof getResolvedMountEntries>>[0];
  mount: Awaited<ReturnType<typeof resolveMountsForFolder>>['mounts'][0];
  backend: FilePersistenceProvider;
}

/**
 * Resolves backends that have both a mount and an initialized provider.
 */
async function getViableBackends(file: File): Promise<ViableBackend[]> {
  const {mounts, mountsMap} = await resolveMountsForFolder({
    workspaceId: file.workspaceId,
    namepath: file.namepath.slice(0, -1),
  });
  const configs = await getBackendConfigsWithIdList(
    compact(mounts.map(mount => mount.configId))
  );
  const providersMap = await initBackendProvidersForMounts(mounts, configs);
  const resolvedEntries = await getResolvedMountEntries(file.resourceId);

  const viableBackends: ViableBackend[] = [];

  for (const entry of resolvedEntries) {
    const mount = mountsMap[entry.mountId];
    if (!mount) {
      continue;
    }

    const backend = providersMap[mount.resourceId];
    if (!backend) {
      continue;
    }

    viableBackends.push({entry, mount, backend});
  }

  return viableBackends;
}

export type ReadPersistedFileResult = {
  streams: Readable[];
  size?: number;
  ranges?: Range[];
};

function stopStreamsOnAbort(streams: Readable[], signal?: AbortSignal) {
  if (!signal) return;
  for (const stream of streams) {
    const abort = () => stream.destroy(new Error('Client disconnected'));
    if (signal.aborted) abort();
    else {
      signal.addEventListener('abort', abort, {once: true});
      stream.once('close', () => signal.removeEventListener('abort', abort));
    }
  }
}

/** Read file bytes from the first viable backend (full file or ranges). */
export async function readPersistedFile(
  file: File,
  ranges?: Range[],
  signal?: AbortSignal
): Promise<ReadPersistedFileResult> {
  signal?.throwIfAborted();
  const viableBackends = await getViableBackends(file);
  signal?.throwIfAborted();

  if (viableBackends.length === 0) {
    return {
      streams: [],
      size: 0,
    };
  }

  for (const {entry, mount, backend} of viableBackends) {
    try {
      const filepath = stringifyFilenamepath({
        namepath: entry.backendNamepath,
        ext: entry.backendExt,
      });

      const readFileParams = {
        filepath,
        workspaceId: file.workspaceId,
        fileId: entry.forId,
        mount,
        signal,
      } satisfies Partial<FilePersistenceGetFileParams>;

      if (ranges && ranges.length > 0) {
        const streams: Readable[] = [];
        for (const range of ranges) {
          const persistedFile = await backend.readFile({
            ...readFileParams,
            rangeStart: range.start,
            rangeEnd: range.end,
          });
          if (signal?.aborted) {
            persistedFile?.body?.destroy();
            throw signal.reason;
          }

          if (persistedFile?.body) {
            streams.push(persistedFile.body);
          }
        }

        if (streams.length > 0) {
          stopStreamsOnAbort(streams, signal);
          return {
            streams,
            size: file.size,
            ranges,
          };
        }
      } else {
        const persistedFile = await backend.readFile(readFileParams);
        if (signal?.aborted) {
          persistedFile?.body?.destroy();
          throw signal.reason;
        }

        if (persistedFile?.body) {
          stopStreamsOnAbort([persistedFile.body], signal);
          return {
            streams: [persistedFile.body],
            size: persistedFile.size,
          };
        }
      }
    } catch (error) {
      if (signal?.aborted) throw signal.reason ?? error;
      kIjxUtils.logger().error({
        message: 'Error reading persisted file',
        reason: error,
        fileId: file.resourceId,
        mountId: entry.mountId,
        resolvedEntryId: entry.resourceId,
      });
    }
  }

  return {
    streams: [],
    size: 0,
  };
}
