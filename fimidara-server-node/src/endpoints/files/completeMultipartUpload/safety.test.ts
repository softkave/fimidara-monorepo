import {beforeEach, expect, test, vi} from 'vitest';
import {runCompleteMultipartUploadJob} from '../../jobs/runners/runCompleteMultipartUploadJob.js';
import {completeMultipartUploadJoiSchema} from './validation.js';

const mocks = vi.hoisted(() => ({
  getFile: vi.fn(),
  getParts: vi.fn(),
  assemble: vi.fn(),
  commit: vi.fn(),
}));
vi.mock('../../../contexts/ijx/injectables.js', () => ({
  kIjxSemantic: {
    file: () => ({getOneById: mocks.getFile}),
    filePart: () => ({getManyByMultipartIdAndPart: mocks.getParts}),
  },
  kIjxUtils: {
    redlock: () => ({
      using: (
        _key: string,
        _duration: number,
        fn: (signal: AbortSignal) => unknown
      ) => fn(new AbortController().signal),
    }),
    promises: () => ({callAndForget: vi.fn()}),
  },
}));
vi.mock('../../fileBackends/mountUtils.js', () => ({
  resolveBackendsMountsAndConfigs: () => ({
    primaryMount: {},
    primaryBackend: {completeMultipartUpload: mocks.assemble},
  }),
}));
vi.mock('../utils/prepareMountFilepath.js', () => ({
  prepareMountFilepath: () => 'doc',
}));
vi.mock('../deleteFile/deleteMultipartUpload.js', () => ({
  deleteMultipartUpload: vi.fn(),
}));
vi.mock('../uploadFile/completeFileUpload.js', () => ({
  completeFileUpload: mocks.commit,
}));

const session = {clientMultipartId: 'client', internalMultipartId: 'upload-a'};
const file = {resourceId: 'doc', ...session};
const run = (ids: number[], identity: Partial<typeof session> = session) =>
  runCompleteMultipartUploadJob({
    type: 'completeMultipartUpload',
    params: {
      fileId: 'doc',
      ...identity,
      requestId: 'request',
      parts: JSON.stringify(ids.map(part => ({part}))),
    },
  });
beforeEach(() => {
  vi.resetAllMocks();
  mocks.getFile.mockResolvedValue(file);
  mocks.getParts.mockResolvedValue(
    [3, 1].map(part => ({part, fileId: 'doc', size: 4}))
  );
});
test.each([[0], [-1], [1.5], [10001], [1, 1]].map(ids => ({ids})))(
  'rejects invalid manifest $ids',
  ({ids}) => {
    const validate = (numbers: number[]) =>
      completeMultipartUploadJoiSchema.validate({
        clientMultipartId: 'client',
        parts: numbers.map(part => ({part})),
      });
    expect(validate([3, 1]).error).toBeUndefined();
    expect(validate(ids).error).toBeDefined();
  }
);
test('stale, aborted and unbound jobs cannot finalize a replacement', async () => {
  mocks.getFile
    .mockResolvedValueOnce({...file, internalMultipartId: 'upload-b'})
    .mockResolvedValueOnce({
      ...file,
      clientMultipartId: null,
      internalMultipartId: null,
    });
  await expect(run([1, 3])).rejects.toMatchObject({statusCode: 409});
  await expect(run([1, 3])).rejects.toMatchObject({statusCode: 409});
  await expect(run([1, 3], {})).rejects.toMatchObject({statusCode: 409});
  expect(mocks.assemble).not.toHaveBeenCalled();
  expect(mocks.commit).not.toHaveBeenCalled();
});
test('checks again after reading the part list', async () => {
  mocks.getFile
    .mockResolvedValueOnce(file)
    .mockResolvedValueOnce({...file, internalMultipartId: 'upload-b'});
  await expect(run([1, 3])).rejects.toMatchObject({statusCode: 409});
  expect(mocks.assemble).not.toHaveBeenCalled();
});
test('a missing middle part or duplicate row prevents publishing', async () => {
  await expect(run([1, 2, 3])).rejects.toMatchObject({statusCode: 400});
  mocks.getParts.mockResolvedValue([1, 1].map(part => ({fileId: 'doc', part})));
  await expect(run([1, 3])).rejects.toMatchObject({statusCode: 400});
  expect(mocks.assemble).not.toHaveBeenCalled();
  expect(mocks.commit).not.toHaveBeenCalled();
});
test('assembles exactly the requested parts in part number order', async () => {
  await run([3, 1]);
  expect(
    mocks.assemble.mock.calls[0][0].parts.map((p: {part: number}) => p.part)
  ).toEqual([1, 3]);
  expect(mocks.commit).toHaveBeenCalledWith(expect.objectContaining({size: 8}));
});
