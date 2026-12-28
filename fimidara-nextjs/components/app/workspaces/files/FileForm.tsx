import { Button } from "@/components/ui/button.tsx";
import { Form } from "@/components/ui/form.tsx";
import { cn } from "@/components/utils.ts";
import { FormAlert } from "@/components/utils/FormAlert";
import { useToast } from "@/hooks/use-toast.ts";
import { addRootnameToPath, folderConstants } from "@/lib/definitions/folder";
import { useWorkspaceFileUpdateMutationHook } from "@/lib/hooks/mutationHooks";
import { useFormHelpers } from "@/lib/hooks/useFormHelpers";
import { useUploadBatch } from "./useUploadBatch";
import { zodResolver } from "@hookform/resolvers/zod";
import { File as FimidaraFile, stringifyFimidaraFilepath } from "fimidara";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { FilesFormUploadProgress } from "./FilesFormUploadProgress";
import { MultipleFilesForm } from "./MultipleFilesForm";
import { SingleFileForm } from "./SingleFileForm";
import { SingleFileFormValue } from "./types";
import { getNewFileLocalId } from "./utils";
import { fileFormValidationSchema } from "./validation";

export interface FileFormValue {
  files: Array<SingleFileFormValue>;
}

const initialValues: FileFormValue = {
  files: [],
};

function getFileFormInputFromFile(item: FimidaraFile): FileFormValue {
  return {
    files: [
      {
        __localId: getNewFileLocalId(),
        resourceId: item.resourceId,
        name: item.name,
        description: item.description,
        encoding: item.encoding,
        mimetype: item.mimetype,
      },
    ],
  };
}

export interface FileFormProps {
  file?: FimidaraFile;
  className?: string;
  /** file parent folder without rootname. */
  folderpath?: string;
  workspaceId: string;
  workspaceRootname: string;
}

export default function FileForm(props: FileFormProps) {
  const { file, className, folderpath, workspaceId, workspaceRootname } = props;
  const { toast } = useToast();
  const form = useForm<z.infer<typeof fileFormValidationSchema>>({
    resolver: zodResolver(fileFormValidationSchema),
    defaultValues: file ? getFileFormInputFromFile(file) : initialValues,
  });

  const updateHook = useWorkspaceFileUpdateMutationHook({
    onSuccess() {
      toast({ title: "File updated" });
    },
  });

  const rows = form.watch("files");
  const batch = useUploadBatch({
    workspaceId,
    replaceId: file?.resourceId,
    getRows: () => form.getValues("files"),
    getPath: (entry) =>
      file
        ? stringifyFimidaraFilepath(file, workspaceRootname)
        : addRootnameToPath(
            [folderpath, entry.name]
              .filter(Boolean)
              .join(folderConstants.nameSeparator),
            workspaceRootname
          ),
    onSuccess(index, id) {
      form.setValue(`files.${index}.resourceId`, id);
      if (file) {
        form.setValue(`files.${index}.file`, undefined);
        toast({ title: "File replaced" });
      }
    },
  });

  const onSubmit = async ({ files }: FileFormValue) => {
    if (batch.uploading) return;
    const [entry] = files;
    if (file && !entry.file) {
      updateHook.run({
        fileId: file.resourceId,
        file: {
          description: entry.description || undefined,
          mimetype: entry.mimetype,
        },
      });
    } else {
      await batch.run(files);
    }
  };

  const loading = updateHook.loading || batch.uploading;
  const error = updateHook.error;
  useFormHelpers(form, { errors: error });

  let contentNode: React.ReactNode = null;

  if (file) {
    contentNode = (
      <SingleFileForm disabled={loading} isExistingFile form={form} index={0} />
    );
  } else {
    contentNode = (
      <div className="mb-4">
        <MultipleFilesForm
          form={form}
          disabled={loading}
          workspaceId={workspaceId}
        />
      </div>
    );
  }

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className={cn("space-y-8 max-w-full", className)}
      >
        <FormAlert error={error} />
        <div className="space-y-4">{contentNode}</div>
        {batch.summary && <p role="status">{batch.summary}</p>}
        <FilesFormUploadProgress
          identifiers={batch.progress.identifiers}
          onDismiss={batch.progress.clearProgress}
        />
        <div>
          <Button
            type="submit"
            disabled={
              !file && !!rows.length && rows.every((row) => !!row.resourceId)
            }
            loading={loading}
            className="w-full"
          >
            {file
              ? "Update File"
              : batch.failed
              ? "Retry pending uploads"
              : "Upload File"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
