import * as fs from 'fs';
import {mkdtemp, readdir, readFile, rm, utimes, writeFile} from 'fs/promises';
import {MfdocEndpointError} from 'mfdoc-js-sdk-base';
import {tmpdir} from 'os';
import {join} from 'path';
import {Readable} from 'stream';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {copyFile, copyToLocalFile} from '../copyFile.js';

vi.mock('fs', async importOriginal => {
  const original = await importOriginal<typeof fs>();
  return {...original, createWriteStream: vi.fn(original.createWriteStream)};
});
const api = vi.hoisted(() => ({
  readFile: vi.fn(),
  getFileDetails: vi.fn(),
  upload: vi.fn(),
}));
vi.mock('../../fimidara.js', () => ({getFimidara: () => ({files: api})}));
vi.mock('../../../multipart/multipartNode.js', () => ({
  multipartUploadNode: api.upload,
}));

let dir: string;
let path: string;
const remote = 'root/file';
const sync = () =>
  copyFile(remote, path, {
    direction: 'both',
    silent: true,
    localpath: path,
    fimidarapath: remote,
    clientMultipartIdPrefix: 'test',
  });
const details = (lastUpdatedAt: number, size = 6) =>
  api.getFileDetails.mockResolvedValue({file: {lastUpdatedAt, size}});
beforeEach(async () => {
  vi.clearAllMocks();
  dir = await mkdtemp(join(tmpdir(), 'fimidara-download-'));
  path = join(dir, 'file');
  await writeFile(path, 'local');
  await utimes(path, 100, 100);
  details(200000);
  api.readFile.mockImplementation(() => Readable.from(['remote']));
  api.upload.mockImplementation(async ({data}) => {
    for await (const chunk of data) expect(chunk.toString()).toBe('local');
  });
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(dir, {recursive: true, force: true});
});
test.each(['request', 'stream', 'short', 'write'])(
  'preserves local bytes on %s failure',
  async kind => {
    if (kind === 'request')
      api.readFile.mockRejectedValue(new Error('offline'));
    if (kind === 'stream')
      api.readFile.mockResolvedValue(
        Readable.from(
          (async function* () {
            yield 'part';
            throw new Error('interrupted');
          })()
        )
      );
    if (kind === 'short')
      api.readFile.mockResolvedValue(Readable.from(['part']));
    if (kind === 'write') {
      const {createWriteStream: create} = await vi.importActual<typeof fs>(
        'fs'
      );
      vi.mocked(fs.createWriteStream).mockImplementationOnce(() => create(dir));
    }
    await expect(sync()).rejects.toThrow();
    expect(await readFile(path, 'utf8')).toBe('local');
    expect(await readdir(dir)).toEqual(['file']);
  }
);
test('a failed new download leaves no placeholder', async () => {
  api.readFile.mockRejectedValue(new Error('offline'));
  await expect(
    copyToLocalFile(remote, join(dir, 'new'), {silent: true})
  ).rejects.toThrow();
  expect(await readdir(dir)).toEqual(['file']);
});
test.each([true, false])(
  'downloads newer remote and skips repeat, local exists = %s',
  async exists => {
    if (!exists) await rm(path);
    await sync();
    await sync();
    expect(await readFile(path, 'utf8')).toBe('remote');
    expect(api.readFile).toHaveBeenCalledTimes(1);
    expect(api.upload).not.toHaveBeenCalled();
  }
);
test.each([true, false])(
  'uploads newer local, remote exists = %s',
  async exists => {
    if (exists) details(50000);
    else
      api.getFileDetails.mockRejectedValue(
        Object.assign(Object.create(MfdocEndpointError.prototype), {
          statusCode: 404,
        })
      );
    await sync();
    expect(api.upload).toHaveBeenCalledTimes(1);
    expect(api.readFile).not.toHaveBeenCalled();
  }
);
test('refuses a size conflict or failed remote lookup', async () => {
  details(100000);
  await expect(sync()).rejects.toThrow('conflict');
  api.getFileDetails.mockRejectedValue(new Error('offline'));
  await expect(sync()).rejects.toThrow('offline');
  expect(api.upload).not.toHaveBeenCalled();
  expect(api.readFile).not.toHaveBeenCalled();
});

test('does not overwrite a local edit made while downloading', async () => {
  api.readFile.mockImplementationOnce(async () => {
    await writeFile(path, 'concurrent edit');
    return Readable.from(['remote']);
  });
  await expect(sync()).rejects.toThrow('changed during download');
  expect(await readFile(path, 'utf8')).toBe('concurrent edit');
  expect(await readdir(dir)).toEqual(['file']);
});
