import {mkdtemp, rm} from 'fs/promises';
import {tmpdir} from 'os';
import {join} from 'path';
import {Readable} from 'stream';
import {text} from 'stream/consumers';
import {expect, test, vi} from 'vitest';
import {LocalFsFilePersistenceProvider} from '../LocalFsFilePersistenceProvider.js';
import {MemoryFilePersistenceProvider} from '../MemoryFilePersistenceProvider.js';

vi.mock('../../ijx/injectables.js', () => ({
  kIjxUtils: {promises: () => ({callAndForget: vi.fn()})},
}));

test.each(['disk', 'memory'])(
  '%s keeps the last good file when a part is unavailable',
  async kind => {
    const root = await mkdtemp(join(tmpdir(), 'fimidara-parts-'));
    try {
      const backend =
        kind === 'disk'
          ? new LocalFsFilePersistenceProvider({
              dir: join(root, 'files'),
              partsDir: join(root, 'parts'),
            })
          : new MemoryFilePersistenceProvider();
      const base = {
        workspaceId: 'workspace',
        fileId: 'file',
        filepath: 'doc',
        mount: {
          resourceId: 'mount',
          namepath: [],
          mountedFrom: [],
          backend: 'fimidara' as const,
        },
      };
      await backend.uploadFile({
        ...base,
        body: Readable.from([Buffer.from('original')]),
      });
      const {multipartId} = await backend.startMultipartUpload(base);
      expect((await backend.startMultipartUpload(base)).multipartId).not.toBe(
        multipartId
      );
      const upload = (part: number, content: string) =>
        backend.uploadFile({
          ...base,
          multipartId,
          part,
          body: Readable.from([Buffer.from(content)]),
        });
      const complete = (ids: number[]) =>
        backend.completeMultipartUpload({
          ...base,
          multipartId,
          parts: ids.map(part => ({part, partId: String(part), multipartId})),
        });
      const contents = async () => text((await backend.readFile(base)).body!);
      await upload(1, 'first');
      await upload(3, 'last');
      await expect(complete([1, 2, 3])).rejects.toThrow();
      expect(await contents()).toBe('original');
      await upload(2, 'unused');
      await complete([3, 1]);
      expect(await contents()).toBe('firstlast');
    } finally {
      await rm(root, {force: true, recursive: true});
    }
  }
);
