import { DirectoryUpload, type UploadFile } from "@/components/internal/upload";
import { Button } from "@/components/ui/button.tsx";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form.tsx";
import { InputCounter } from "@/components/ui/input-counter.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { cn } from "@/components/utils.ts";
import { FormAlert } from "@/components/utils/FormAlert";
import { useToast } from "@/hooks/use-toast.ts";
import { addRootnameToPath, folderConstants } from "@/lib/definitions/folder";
import { kAppWorkspacePaths } from "@/lib/definitions/paths/workspace.ts";
import { systemConstants } from "@/lib/definitions/system";
import { useWorkspaceFoldersFetchHook } from "@/lib/hooks/fetchHooks";
import {
  useWorkspaceFolderAddMutationHook,
  useWorkspaceFolderUpdateMutationHook,
} from "@/lib/hooks/mutationHooks";
import { useFormHelpers } from "@/lib/hooks/useFormHelpers";
import { useUploadBatch } from "./useUploadBatch";
import { fileValidationParts } from "@/lib/validation/file";
import { systemValidation } from "@/lib/validation/system";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMount } from "ahooks";
import { Folder, stringifyFimidaraFolderpath } from "fimidara";
import { compact } from "lodash-es";
import { CircleChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { ReactNode, useMemo } from "react";
import { useForm, UseFormReturn } from "react-hook-form";
import { z } from "zod";
import { FilesFormUploadProgress } from "./FilesFormUploadProgress";
import { SelectedFilesForm, selectedFilesSchema } from "./SelectedFilesForm";
import { SingleFileFormValue } from "./types";
import {
  directoryEntryName,
  getFirstFoldername,
  getNewFileLocalId,
  normalizeFimidaraName,
} from "./utils";
import { uploadEntries } from "./validation";

const folderValidation = z.object({
  name: fileValidationParts.filename.min(1),
  description: systemValidation.description.nullable().optional(),
  files: uploadEntries.optional(),
});

export interface FolderFormValues {
  name: string;
  description?: string | null;
  files?: Array<SingleFileFormValue>;
}

function getFolderFormInputFromFolder(item: Folder): FolderFormValues {
  return {
    name: item.name,
    description: item.description,
  };
}

export interface FolderFormProps {
  folder?: Folder;
  className?: string;
  parentId?: string;
  /** folder parent path without rootname */
  parentPath?: string;
  workspaceId: string;
  workspaceRootname: string;
}

export default function FolderForm(props: FolderFormProps) {
  const { folder, className, workspaceId, workspaceRootname } = props;
  const { toast } = useToast();
  const parentPath =
    props.parentPath ||
    (folder
      ? stringifyFimidaraFolderpath({ namepath: folder.namepath.slice(0, -1) })
      : "");

  const router = useRouter();
  const updateHook = useWorkspaceFolderUpdateMutationHook({
    onSuccess(data, params) {
      toast({ title: "Folder updated" });
      router.push(
        kAppWorkspacePaths.folder(workspaceId, data.folder.resourceId)
      );
    },
  });

  const createHook = useWorkspaceFolderAddMutationHook({
    onSuccess(data, params) {
      toast({ title: "Folder created" });
      router.push(
        kAppWorkspacePaths.folder(workspaceId, data.folder.resourceId)
      );
    },
  });

  // We don't need to clear files state for folder/root because uploaded files
  // mutate the list and add themselves
  const { clearFetchState } = useWorkspaceFoldersFetchHook({
    page: 0 /** not necessary */,
    pageSize: 1 /** not necessary */,
    folderId: folder?.resourceId,
    folderpath: folder
      ? addRootnameToPath(folder.namepath, workspaceRootname).join("/")
      : workspaceRootname,
  });

  useMount(() => {
    // TODO: should we have scheduled refresh or refresh on page load instead?
    // Refetch folder children after leaving form
    return () => clearFetchState();
  });

  const form = useForm<z.infer<typeof folderValidation>>({
    resolver: zodResolver(folderValidation),
    defaultValues: folder ? getFolderFormInputFromFolder(folder) : { name: "" },
  });

  const batch = useUploadBatch({
    workspaceId,
    getRows: () => form.getValues("files") ?? [],
    getPath: (entry) =>
      addRootnameToPath(
        compact([parentPath, form.getValues("name"), entry.name]).join(
          folderConstants.nameSeparator
        ),
        workspaceRootname
      ),
    onSuccess(index, id) {
      form.setValue(`files.${index}.resourceId`, id);
    },
  });
  const hookLoading =
    batch.uploading || createHook.loading || updateHook.loading;
  const hookError = createHook.error || updateHook.error;
  useFormHelpers(form, { errors: hookError });

  const wFiles = form.watch("files");
  const wFoldername = form.watch("name");
  const rootLocked =
    hookLoading || !!folder || !!wFiles?.some((row) => row.resourceId);

  const handleCreateFolder = (data: FolderFormValues) => {
    if (!folder) {
      const folderpath = compact([parentPath, data.name]).join(
        folderConstants.nameSeparator
      );

      return createHook.runAsync({
        folderpath: addRootnameToPath(folderpath, workspaceRootname),
        description: data.description || undefined,
      });
    }
  };

  const handleUpdateFolder = (data: FolderFormValues) => {
    const folderpath = addRootnameToPath(
      compact([parentPath, data.name]).join(folderConstants.nameSeparator),
      workspaceRootname
    );

    return updateHook.runAsync({
      // folderId: folder.resourceId,
      folderpath,
      folder: { description: data.description || undefined },
    });
  };

  const onSubmit = async (data: z.infer<typeof folderValidation>) => {
    if (hookLoading) return;
    if (data.files?.length) {
      const complete = await batch.run(data.files);
      if (complete && data.description) await handleUpdateFolder(data);
    } else if (folder) {
      await handleUpdateFolder(data);
    } else {
      await handleCreateFolder(data);
    }
  };

  const autofillName = useMemo(() => {
    const foldername = getFirstFoldername(
      compact(wFiles?.map((file) => file.file?.webkitRelativePath))
    );
    return foldername ? normalizeFimidaraName(foldername) : undefined;
  }, [wFiles]);

  const onAutofillName = () => {
    if (!autofillName || folder) {
      return;
    }

    form.setValue("name", autofillName);
  };

  const nameNode = (
    <FormField
      control={form.control}
      name="name"
      render={({ field }) => {
        return (
          <FormItem>
            <FormLabel required>Folder Name</FormLabel>
            <FormControl>
              <div>
                <Input
                  {...field}
                  placeholder="Enter folder name"
                  disabled={rootLocked}
                  maxLength={folderConstants.maxFolderNameLength}
                  autoComplete="off"
                />
                <InputCounter
                  count={field.value?.length || 0}
                  maxCount={folderConstants.maxFolderNameLength}
                  onTruncate={() => {
                    form.setValue(
                      "name",
                      field.value?.slice(0, folderConstants.maxFolderNameLength)
                    );
                  }}
                  className="mt-1"
                />
                {autofillName && !rootLocked && (
                  <Button
                    type="button"
                    variant="link"
                    onClick={onAutofillName}
                    className="space-x-2 flex px-0"
                  >
                    <CircleChevronRight className="h-4 w-4" />
                    <span>
                      Use <strong>{autofillName}</strong> from selected files
                    </span>
                  </Button>
                )}
              </div>
            </FormControl>
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );

  const descriptionNode = (
    <FormField
      control={form.control}
      name="description"
      render={({ field }) => {
        return (
          <FormItem>
            <FormLabel>Description</FormLabel>
            <FormControl>
              <div>
                <Textarea
                  {...field}
                  value={field.value || ""}
                  placeholder="Enter folder description"
                  maxLength={systemConstants.maxDescriptionLength}
                />
                <InputCounter
                  count={field.value?.length || 0}
                  maxCount={systemConstants.maxDescriptionLength}
                  onTruncate={() => {
                    form.setValue(
                      "description",
                      field.value?.slice(
                        0,
                        systemConstants.maxDescriptionLength
                      )
                    );
                  }}
                  className="mt-1"
                />
              </div>
            </FormControl>
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );

  // TODO: include max file size
  const selectFolderNode = (
    <FormField
      control={form.control}
      name="files"
      render={({ field }) => (
        <FormItem>
          <FormControl>
            <DirectoryUpload
              disabled={hookLoading}
              showFileList={false}
              buttonText="Select Folder"
              onDirectorySelect={(uploadFiles: UploadFile[]) => {
                const files = uploadFiles.map(
                  (file): SingleFileFormValue => ({
                    file,
                    mimetype: file.type,
                    resourceId: undefined,
                    name: directoryEntryName(file),
                    __localId: getNewFileLocalId(),
                  })
                );

                if (!folder && !wFoldername) {
                  const foldername = normalizeFimidaraName(
                    getFirstFoldername(
                      compact(
                        uploadFiles.map((file) => file.webkitRelativePath)
                      )
                    ) || ""
                  );

                  form.setValue("name", foldername);
                }

                form.setValue("files", files, { shouldValidate: true });
              }}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  let selectedFilesNode: ReactNode = null;

  if (wFiles?.length) {
    selectedFilesNode = (
      <div className="mb-4">
        <SelectedFilesForm
          disabled={hookLoading}
          isDirectory
          workspaceId={workspaceId}
          form={
            form as unknown as UseFormReturn<
              z.infer<typeof selectedFilesSchema>
            >
          }
        />
      </div>
    );
  }

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className={cn("space-y-8", className)}
      >
        <FormAlert error={hookError} />
        {parentPath && <p>{parentPath}/</p>}
        <div className="space-y-4">
          {nameNode}
          {descriptionNode}
          {selectFolderNode}
          {selectedFilesNode}
        </div>
        {batch.summary && <p role="status">{batch.summary}</p>}
        <FilesFormUploadProgress
          identifiers={batch.progress.identifiers}
          onDismiss={batch.progress.clearProgress}
        />
        <div>
          <Button type="submit" loading={hookLoading} className="w-full">
            {batch.failed ? "Retry pending uploads" : "Submit"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
