import { fileValidationParts } from "@/lib/validation/file";
import { systemValidation } from "@/lib/validation/system";
import type { SingleFileFormValue } from "./types";
import { z } from "zod";

export const newFileValidationSchema = z.object({
  name: z
    .string()
    .refine(
      (name) =>
        name
          .split("/")
          .every(
            (segment) =>
              segment !== "." &&
              segment !== ".." &&
              segment.trim() === segment &&
              fileValidationParts.filename.safeParse(segment).success
          ),
      "Use a valid name of 1–70 characters for each file and folder."
    ),
  description: systemValidation.description.nullable().optional(),
  file: z.custom<SingleFileFormValue["file"]>(
    (value) => value === undefined || value instanceof File
  ),
  encoding: z.string().optional(),
  mimetype: z.string().optional(),
  resourceId: z.string().optional(),
  __localId: z.string(),
});

// All entries in either form share the same parent and selected root.
export const uploadEntries = z
  .array(newFileValidationSchema)
  .superRefine((entries, ctx) => {
    const seen = new Map<string, number>();
    const duplicates = new Set<number>();
    entries.forEach(({ name }, index) => {
      const first = seen.get(name);
      if (first === undefined) seen.set(name, index);
      else duplicates.add(first).add(index);
    });
    duplicates.forEach((index) =>
      ctx.addIssue({
        code: "custom",
        path: [index, "name"],
        message:
          "Another file has this destination. Rename or remove one of them.",
      })
    );
  });

export const fileFormValidationSchema = z.object({
  files: uploadEntries.refine(
    (files) => files.length > 0,
    "Select a file to upload."
  ),
});
