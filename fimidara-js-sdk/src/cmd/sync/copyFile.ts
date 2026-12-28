import {createReadStream, createWriteStream, Stats} from 'fs';
import {mkdir, mkdtemp, rename, rm, stat, utimes} from 'fs/promises';
import {dirname, join} from 'path';
import {Readable} from 'stream';
import {pipeline} from 'stream/promises';
import {MfdocEndpointError} from 'mfdoc-js-sdk-base';
import type {File} from '../../endpoints/publicTypes.js';
import {multipartUploadNode} from '../../multipart/multipartNode.js';
import {getFimidara} from '../fimidara.js';
import {IFimidaraCmdOpts} from '../types.js';
import {IFimidaraSyncRuntimeOpts, kFimidaraSyncDirection} from './types.js';

async function localStats(path: string) {
  try {
    return await stat(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return undefined;
  }
}

export async function copyToLocalFile(
  fimidarapath: string,
  localpath: string,
  opts: IFimidaraCmdOpts,
  remote?: Pick<File, 'size' | 'lastUpdatedAt'>
) {
  if (!opts.silent) {
    console.log(`down "${fimidarapath}"`);
    console.log(`     "${localpath}"`);
  }

  const dir = dirname(localpath);
  await mkdir(dir, {recursive: true});
  const previous = await localStats(localpath);
  const staging = await mkdtemp(join(dir, '.fimidara-'));
  const target = join(staging, 'download');
  try {
    const body = await getFimidara(opts).files.readFile(
      {filepath: fimidarapath},
      {responseType: 'stream'}
    );
    const output = createWriteStream(target, {mode: previous?.mode});
    await pipeline(body as Readable, output);
    if (remote) {
      if (output.bytesWritten !== remote.size) {
        throw new Error(`Incomplete download of ${fimidarapath}`);
      }
      const modified = new Date(remote.lastUpdatedAt);
      await utimes(target, modified, modified);
    }
    const current = await localStats(localpath);
    if (
      current?.size !== previous?.size ||
      current?.ino !== previous?.ino ||
      current?.ctimeMs !== previous?.ctimeMs
    ) {
      throw new Error(`Local file changed during download: ${localpath}`);
    }
    await rename(target, localpath);
  } finally {
    await rm(staging, {recursive: true, force: true});
  }
}

export async function copyToFimidaraFile(
  fimidarapath: string,
  localpath: string,
  stats: Pick<Stats, 'size'>,
  opts: IFimidaraCmdOpts &
    Pick<IFimidaraSyncRuntimeOpts, 'clientMultipartIdPrefix'>
) {
  if (!opts.silent) {
    console.log(`up "${localpath}"`);
    console.log(`   "${fimidarapath}"`);
  }

  const rstream = createReadStream(localpath, {autoClose: true});
  const endpoints = getFimidara(opts);
  const clientMultipartId = `${opts.clientMultipartIdPrefix}-${Buffer.from(
    fimidarapath
  ).toString('base64')}`;

  await multipartUploadNode({
    endpoints,
    clientMultipartId,
    size: stats.size,
    filepath: fimidarapath,
    data: rstream,
  });
}

export async function copyFile(
  fimidarapath: string,
  localpath: string,
  opts: IFimidaraSyncRuntimeOpts,
  knownRemote?: File
) {
  if (opts.direction === kFimidaraSyncDirection.down) {
    return copyToLocalFile(fimidarapath, localpath, opts, knownRemote);
  }
  if (opts.direction === kFimidaraSyncDirection.up) {
    return copyToFimidaraFile(
      fimidarapath,
      localpath,
      await stat(localpath),
      opts
    );
  }

  // A failed lookup is not evidence that the remote file is missing.
  let remote: File | undefined;
  try {
    remote =
      knownRemote ??
      (await getFimidara(opts).files.getFileDetails({filepath: fimidarapath}))
        .file;
  } catch (error) {
    if (!(error instanceof MfdocEndpointError && error.statusCode === 404))
      throw error;
  }

  const local = await localStats(localpath);
  if (!local) {
    if (!remote) throw new Error(`No file to sync: ${fimidarapath}`);
    return copyToLocalFile(fimidarapath, localpath, opts, remote);
  }
  if (!local.isFile()) throw new Error(`Expected a local file: ${localpath}`);
  const modified = Math.floor(local.mtimeMs);
  if (!remote || modified > remote.lastUpdatedAt) {
    return copyToFimidaraFile(fimidarapath, localpath, local, opts);
  }
  if (modified < remote.lastUpdatedAt) {
    return copyToLocalFile(fimidarapath, localpath, opts, remote);
  }
  if (local.size !== remote.size) {
    throw new Error(
      `Sync conflict: same timestamp but different sizes for ${localpath}`
    );
  }
}
