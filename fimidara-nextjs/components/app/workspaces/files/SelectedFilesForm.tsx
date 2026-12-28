import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion.tsx";
import IconButton from "@/components/utils/buttons/IconButton.tsx";
import { StyleableComponentProps } from "@/components/utils/styling/types";
import { kAppWorkspacePaths } from "@/lib/definitions/paths/workspace.ts";
import { CheckCircle2, Trash2 } from "lucide-react";
import Link from "next/link";
import prettyBytes from "pretty-bytes";
import { FieldError, UseFormReturn } from "react-hook-form";
import { z } from "zod";
import { SingleFileForm } from "./SingleFileForm";
import { newFileValidationSchema } from "./validation.ts";

export const selectedFilesSchema = z.object({
  files: z.array(newFileValidationSchema),
});

export interface SelectedFilesFormProps extends StyleableComponentProps {
  form: UseFormReturn<z.infer<typeof selectedFilesSchema>>;
  disabled?: boolean;
  isDirectory?: boolean;
  workspaceId?: string;
}

function getFirstErrorMessage(errors: Record<string, FieldError>) {
  const errorKeys = Object.keys(errors);
  return errorKeys.length ? errors[errorKeys[0]]?.message : undefined;
}

export function SelectedFilesForm(props: SelectedFilesFormProps) {
  const { form, className, style, isDirectory, workspaceId } = props;

  const wFiles = form.watch("files");

  const handleRemoveFile = (index: number) => {
    const update = wFiles.filter((nextValue, nextIndex) => nextIndex !== index);
    form.setValue("files", update, { shouldValidate: true });
  };

  const panelNodes = wFiles.map((value, index) => {
    const errors = form.formState.errors.files?.[index];
    const errorMessage = getFirstErrorMessage(
      (errors || {}) as Record<string, FieldError>
    );
    const isUploaded = !!value.resourceId;
    const fileHref =
      isUploaded && workspaceId
        ? kAppWorkspacePaths.file(workspaceId, value.resourceId!)
        : undefined;

    return (
      <AccordionItem key={value.__localId} value={value.__localId}>
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <AccordionTrigger>
              <span className="min-w-0 break-words">
                {value.name}
                {value.file && (
                  <span className="ml-2 text-muted-foreground">
                    {prettyBytes(value.file.size)}
                  </span>
                )}
                {errorMessage && (
                  <span role="alert" className="block text-sm text-destructive">
                    {errorMessage}
                  </span>
                )}
              </span>
            </AccordionTrigger>
          </div>
          {isUploaded && (
            <span className="inline-flex items-center gap-1 text-sm text-green-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Uploaded
              {fileHref && (
                <Link
                  href={fileHref}
                  aria-label={`Open ${value.name}`}
                  className="text-primary hover:underline"
                >
                  Open
                </Link>
              )}
            </span>
          )}
          <IconButton
            disabled={props.disabled}
            buttonProps={{ "aria-label": `Remove ${value.name}` }}
            onClick={() => handleRemoveFile(index)}
            icon={<Trash2 className="h-4 w-4" />}
          />
        </div>
        <AccordionContent>
          <SingleFileForm
            key={value.__localId}
            index={index}
            form={form}
            disabled={props.disabled || isUploaded}
            isExistingFile={isUploaded}
            isDirectory={isDirectory}
          />
        </AccordionContent>
      </AccordionItem>
    );
  });

  const collapseNode = panelNodes.length ? (
    <div className="mb-4">
      <Accordion>{panelNodes}</Accordion>
    </div>
  ) : null;

  return (
    <div className={className} style={style}>
      {collapseNode}
    </div>
  );
}
