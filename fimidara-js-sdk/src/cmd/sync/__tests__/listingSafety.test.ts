import {mkdtemp, readFile, rm, writeFile} from 'fs/promises';
import {tmpdir} from 'os';
import {join} from 'path';
import {expect, test, vi} from 'vitest';
import {getFullFolderContent} from '../../../folder/getFullFolderContent.js';
import {getNodeDirContent} from '../../../node/getNodeDirContent.js';
import {getFimidara} from '../../fimidara.js';
import {copyFolderFiles} from '../copyFolderFiles.js';

const list = vi.hoisted(() => vi.fn());
vi.mock('../../fimidara.js', () => ({
  getFimidara: () => ({folders: {listFolderContent: list}}),
}));

const empty = {files: [], folders: []};
test.each([undefined, 0, 3])('advances from page %s', async page => {
  list
    .mockReset()
    .mockResolvedValueOnce({...empty, files: [{name: 'one'}]})
    .mockResolvedValueOnce({...empty, folders: [{name: 'two'}]})
    .mockResolvedValueOnce(empty);
  const result = await getFullFolderContent(getFimidara({}), {page});
  const start = page ?? 0;
  expect(list.mock.calls.map(([input]) => input.page)).toEqual([
    start,
    start + 1,
    start + 2,
  ]);
  expect(result.files).toHaveLength(1);
  expect(result.folders).toHaveLength(1);
});

test('a warning even on the last page prevents matchTree deletion until a complete scan', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'fimidara-list-'));
  const local = join(dir, 'keep');
  try {
    await writeFile(local, 'keep');
    const content = await getNodeDirContent({folderpath: dir});
    const sync = () =>
      copyFolderFiles(
        'root',
        dir,
        {
          direction: 'down',
          matchTree: true,
          silent: true,
          clientMultipartIdPrefix: 'test',
        },
        content
      );
    list
      .mockReset()
      .mockResolvedValueOnce({...empty, folders: [{}]})
      .mockResolvedValueOnce({
        ...empty,
        notes: [{code: 'mountsNotCompletelyIngested'}],
      })
      .mockResolvedValueOnce(empty);
    await expect(sync()).rejects.toThrow('Incomplete remote listing');
    expect(await readFile(local, 'utf8')).toBe('keep');
    await sync();
    await expect(readFile(local)).rejects.toMatchObject({code: 'ENOENT'});
  } finally {
    await rm(dir, {recursive: true, force: true});
  }
});
