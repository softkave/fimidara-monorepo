import {
  SingleFileUpload,
  type UploadFile,
} from "@/components/internal/upload";
import { Button } from "@/components/ui/button.tsx";
import {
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
import { StyleableComponentProps } from "@/components/utils/styling/types";
import { folderConstants } from "@/lib/definitions/folder.ts";
import { systemConstants } from "@/lib/definitions/system";
import { FileUp } from "lucide-react";
import prettyBytes from "pretty-bytes";
import { UseFormReturn } from "react-hook-form";
import { pathExtension } from "softkave-js-utils";
import { z } from "zod";
import { normalizeFimidaraName, replacementFields } from "./utils";
import { fileFormValidationSchema } from "./validation.ts";

export interface SingleFileFormProps extends StyleableComponentProps {
  disabled?: boolean;
  isDirectory?: boolean;
  index: number;
  form: UseFormReturn<z.infer<typeof fileFormValidationSchema>>;
  isExistingFile: boolean;
}

const kFileMessages = {
  nameLabel: "File Name",
  invalidNameError: "Name can include the file's extension, e.g image.png",
  namePlaceholder: "Enter file name",
  descriptionLabel: "Description",
  descriptionPlaceholder: "Enter file description",
  existingFileButtonTitle: "Replace File",
  newFileButtonTitle: "Select File",
  autofillText: (name: string) => (
    <div className="inline-flex flex-wrap">
      <span>Use&nbsp;</span>
      <strong className="underline whitespace-normal text-left break-words">
        {name}
      </strong>
      &nbsp;
      <span>from selected file</span>
    </div>
  ),
} as const;

export function SingleFileForm(props: SingleFileFormProps) {
  const { form, index, style, className, isDirectory, isExistingFile } = props;
  const messages = kFileMessages;
  const wFiles = form.watch("files");

  const entry = wFiles[index];
  const selectedFileName = entry?.file?.name;
  const normalizedSelectedFileName =
    selectedFileName && !isExistingFile
      ? entry.name.slice(0, entry.name.lastIndexOf("/") + 1) +
        normalizeFimidaraName(selectedFileName)
      : undefined;
  const nameNode = (
    <FormField
      control={form.control}
      name={`files.${index}.name`}
      render={({ field }) => {
        return (
          <FormItem>
            <FormLabel required>
              {isDirectory ? "Relative path" : messages.nameLabel}
            </FormLabel>
            <FormControl>
              <div>
                <Input
                  {...field}
                  maxLength={
                    isDirectory
                      ? undefined
                      : folderConstants.maxFolderNameLength
                  }
                  placeholder={messages.namePlaceholder}
                  disabled={field.disabled || isExistingFile}
                  autoComplete="off"
                  onChange={(evt) => {
                    field.onChange(evt);
                    void form.trigger("files");
                  }}
                />
                {!isDirectory && !isExistingFile && (
                  <InputCounter
                    count={field.value?.length ?? 0}
                    maxCount={folderConstants.maxFolderNameLength}
                    onTruncate={() => {
                      const extName = pathExtension({ input: field.value });
                      const truncatedName =
                        field.value?.slice(
                          /** start */ 0,
                          folderConstants.maxFolderNameLength -
                            extName.length -
                            /** dot */ 1
                        ) +
                        /** extension dot */ "." +
                        extName;

                      form.setValue(`files.${index}.name`, truncatedName);
                    }}
                    className="mt-1"
                  />
                )}
                {normalizedSelectedFileName && (
                  <Button
                    variant="link"
                    onClick={() => {
                      form.setValue(
                        `files.${index}.name`,
                        normalizedSelectedFileName,
                        { shouldValidate: true }
                      );
                    }}
                    type="button"
                    className="h-auto pl-0 pr-0"
                  >
                    {messages.autofillText(normalizedSelectedFileName)}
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
      name={`files.${index}.description`}
      render={({ field }) => (
        <FormItem>
          <FormLabel>Description</FormLabel>
          <FormControl>
            <div>
              <Textarea
                {...field}
                value={field.value || ""}
                placeholder={messages.descriptionPlaceholder}
                maxLength={systemConstants.maxDescriptionLength}
              />
              <InputCounter
                count={field.value?.length || 0}
                maxCount={folderConstants.maxFolderNameLength}
                onTruncate={() => {
                  form.setValue(
                    `files.${index}.description`,
                    field.value?.slice(0, folderConstants.maxFolderNameLength)
                  );
                }}
                className="mt-1"
              />
            </div>
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  // TODO: include max file size
  const selectFileNode = (
    <FormField
      control={form.control}
      name={`files.${index}.file`}
      render={({ field }) => (
        <FormItem>
          <FormControl>
            <SingleFileUpload
              disabled={props.disabled || field.disabled}
              value={field.value ? [field.value] : []}
              onFileSelect={(uploadFile: UploadFile) => {
                const fields = replacementFields(uploadFile);
                field.onChange(fields.file);
                form.setValue(`files.${index}.mimetype`, fields.mimetype);
                form.setValue(`files.${index}.encoding`, fields.encoding);
              }}
              showFileList={false}
              showUploadButton={true}
            >
              <div className="space-x-4">
                <Button
                  title={
                    isExistingFile || field.value
                      ? messages.existingFileButtonTitle
                      : messages.newFileButtonTitle
                  }
                  type="button"
                  variant="outline"
                >
                  <div className="space-x-2 flex items-center">
                    <FileUp className="h-4 w-4" />
                    <span>
                      {isExistingFile || field.value
                        ? messages.existingFileButtonTitle
                        : messages.newFileButtonTitle}
                    </span>
                  </div>
                </Button>
                {field.value ? (
                  <span className="text-secondary">
                    {prettyBytes(field.value.size)}
                  </span>
                ) : null}
              </div>
            </SingleFileUpload>
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  // TODO: should "uploading files progress" below open the progress drawer on
  // click?
  return (
    <fieldset
      disabled={props.disabled}
      className={cn(className, "space-y-8 min-w-0")}
      style={style}
    >
      {nameNode}
      {descriptionNode}
      {selectFileNode}
    </fieldset>
  );
}
