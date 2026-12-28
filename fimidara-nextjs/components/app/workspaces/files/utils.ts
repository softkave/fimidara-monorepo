import { fileValidationParts } from "@/lib/validation/file";
import type { SingleFileFormValue } from "./types";

const kImageExtensions = new Set([
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "avif",
  "tiff",
  "tif",
  "bmp",
  "svg",
  "heic",
  "heif",
]);

export function isImageFile(file: {
  ext?: string;
  mimetype?: string;
  name?: string;
}): boolean {
  if (file.mimetype?.toLowerCase().startsWith("image/")) {
    return true;
  }

  const ext = (file.ext || file.name?.split(".").pop() || "").toLowerCase();

  return kImageExtensions.has(ext);
}

export function getNewFileLocalId() {
  return Math.random().toString();
}

/** Strip characters that fail file/folder name validation, preserving path segments. */
export function normalizeFimidaraName(name: string): string {
  return name
    .replace(/\\/g, "/")
    .split("/")
    .map((part) =>
      part
        .replace(new RegExp(fileValidationParts.notNameRegex, "g"), " ")
        .replace(/\s+/g, " ")
        .trim()
    )
    .filter((part) => part.length > 0 && part !== "." && part !== "..")
    .join("/");
}

export function getFirstFoldername(names: string[]) {
  for (const name of names) {
    const foldername = name
      .replace(/\\/g, "/")
      .split("/")
      .find((segment) => !!segment && segment !== "." && segment !== "..");

    if (foldername) {
      return foldername;
    }
  }

  return undefined;
}

/** The selected root is editable separately. Keep the path below it intact. */
export function directoryEntryName(
  file: Pick<File, "name" | "webkitRelativePath">
) {
  const segments = file.webkitRelativePath?.replace(/\\/g, "/").split("/");
  if (!segments || segments.length < 2) return normalizeFimidaraName(file.name);
  // Keep empty segments visible to validation instead of silently flattening them.
  return segments.slice(1).map(normalizeFimidaraName).join("/");
}

export function replacementFields(
  file: NonNullable<SingleFileFormValue["file"]>
) {
  return {
    file,
    mimetype: file.type || "application/octet-stream",
    encoding: undefined,
  };
}
