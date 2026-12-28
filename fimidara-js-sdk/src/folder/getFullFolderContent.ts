import {
  FimidaraEndpoints,
  FoldersEndpoints,
} from '../endpoints/publicEndpoints.js';
import {EndpointResultNote, File, Folder} from '../endpoints/publicTypes.js';

/**
 * Retrieves all files and folders from a specified folder by paginating through
 * all available content.
 *
 * This function automatically handles pagination to fetch all content in a
 * single call, making it convenient for cases where you need the complete
 * folder contents without managing pagination manually.
 *
 * @param fimidara - The fimidara SDK instance with authenticated endpoints
 * @param listParams - Parameters for listing folder content (folderId,
 * pageSize, etc.). An explicit page selects the zero-based starting page.
 * @returns Promise resolving to an object containing all files and folders in
 * the specified folder
 *
 * @example
 * ```typescript
 * const content = await getFullFolderContent(fimidara, {
 *   folderId: 'folder-123',
 *   workspaceId: 'workspace-456'
 * });
 * console.log(`Found ${content.files.length} files and ${content.folders.length} folders`);
 * ```
 */
export async function getFullFolderContent(
  fimidara: InstanceType<typeof FimidaraEndpoints>,
  listParams: Parameters<
    InstanceType<typeof FoldersEndpoints>['listFolderContent']
  >[0]
) {
  const files: File[] = [];
  const folders: Folder[] = [];
  const notes: EndpointResultNote[] = [];
  let page = listParams?.page ?? 0;

  while (true) {
    const response = await fimidara.folders.listFolderContent({
      ...listParams,
      page,
    });
    files.push(...response.files);
    folders.push(...response.folders);
    if (response.notes) notes.push(...response.notes);
    if (!response.files.length && !response.folders.length) break;
    page++;
  }

  return {files, folders, notes};
}
