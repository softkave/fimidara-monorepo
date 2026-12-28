import {Readable} from 'stream';
import {expect, test, vi} from 'vitest';
import type {File} from '../../../definitions/file.js';
import {readPersistedFile} from './readPersistedFile.js';

const providers = vi.hoisted(() => ({
  a: {readFile: vi.fn()},
  b: {readFile: vi.fn()},
}));
const mounts = vi.hoisted(() => vi.fn());
vi.mock('../../../contexts/ijx/injectables.js', () => ({
  kIjxUtils: {logger: () => ({error: vi.fn()})},
}));
vi.mock('../utils.js', () => ({stringifyFilenamepath: () => 'doc'}));
vi.mock('../../fileBackends/configUtils.js', () => ({
  getBackendConfigsWithIdList: () => [],
}));
vi.mock('../../fileBackends/mountUtils.js', () => ({
  resolveMountsForFolder: () => ({
    mounts: [],
    mountsMap: {a: {resourceId: 'a'}, b: {resourceId: 'b'}},
  }),
  initBackendProvidersForMounts: () => providers,
  getResolvedMountEntries: mounts,
}));

const file = {namepath: ['doc'], size: 8} as File;
const entries = [{mountId: 'a'}, {mountId: 'b'}];
test('no mounts or exhausted providers return an error instead of empty success', async () => {
  mounts.mockReturnValueOnce([]).mockReturnValue(entries);
  await expect(readPersistedFile(file)).rejects.toMatchObject({
    statusCode: 500,
  });
  providers.a.readFile.mockRejectedValueOnce(new Error('offline'));
  providers.b.readFile.mockRejectedValueOnce(new Error('offline'));
  await expect(readPersistedFile(file)).rejects.toMatchObject({
    statusCode: 500,
  });
});
test('falls back and accepts a real empty file', async () => {
  mounts.mockReturnValue(entries);
  providers.a.readFile.mockResolvedValueOnce(null);
  const body = Readable.from([]);
  providers.b.readFile.mockResolvedValueOnce({body, size: 0});
  const result = await readPersistedFile({...file, size: 0});
  expect(result.size).toBe(0);
  expect(result.streams[0]).toBe(body);
});
test('discards a partial range set and retries all ranges together', async () => {
  mounts.mockReturnValue(entries);
  const discarded = Readable.from(['a']);
  const first = Readable.from(['b']);
  const second = Readable.from(['c']);
  providers.a.readFile
    .mockResolvedValueOnce({body: discarded})
    .mockResolvedValueOnce(null);
  providers.b.readFile
    .mockResolvedValueOnce({body: first})
    .mockResolvedValueOnce({body: second});
  const result = await readPersistedFile(file, [
    {start: 0, end: 0},
    {start: 4, end: 4},
  ]);
  expect(discarded.destroyed).toBe(true);
  expect(result.streams[0]).toBe(first);
  expect(result.streams[1]).toBe(second);
});
test('does not fall back to another backend after an abort', async () => {
  mounts.mockReturnValue(entries);
  providers.b.readFile.mockClear();
  const controller = new AbortController();
  const first = Readable.from(['a']);
  const second = Readable.from(['b']);
  providers.a.readFile
    .mockResolvedValueOnce({body: first})
    .mockImplementationOnce(async () => {
      controller.abort(new Error('Client disconnected'));
      return {body: second};
    });
  await expect(
    readPersistedFile(
      file,
      [
        {start: 0, end: 0},
        {start: 4, end: 4},
      ],
      controller.signal
    )
  ).rejects.toThrow('Client disconnected');
  expect(first.destroyed).toBe(true);
  expect(second.destroyed).toBe(true);
  expect(providers.b.readFile).not.toHaveBeenCalled();
});
test('closes returned streams when the client disconnects', async () => {
  mounts.mockReturnValue(entries);
  const controller = new AbortController();
  const body = Readable.from(['a']);
  providers.a.readFile.mockResolvedValueOnce({body, size: 1});
  await readPersistedFile(file, undefined, controller.signal);
  expect(providers.a.readFile).toHaveBeenLastCalledWith(
    expect.objectContaining({signal: controller.signal})
  );
  controller.abort(new Error('Client disconnected'));
  expect(body.destroyed).toBe(true);
});
