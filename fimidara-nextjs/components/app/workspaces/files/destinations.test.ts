import assert from "node:assert/strict";
import test from "node:test";
import {
  directoryEntryName,
  normalizeFimidaraName,
  replacementFields,
} from "./utils";
import { addRootnameToPath } from "@/lib/definitions/folder";

process.env.NEXT_PUBLIC_WORKSPACE_ID ??= "test";
const { fileFormValidationSchema, uploadEntries } = await import(
  "./validation"
);
const row = (name: string, index: number) => ({
  name,
  __localId: String(index),
});

test("directory entries keep subfolders under a renamed root", () => {
  const names = [
    "photos/front/logo.png",
    "photos\\back\\logo.png",
    "photos/logo.png",
  ].map((webkitRelativePath) =>
    directoryEntryName({ name: "logo.png", webkitRelativePath })
  );
  assert.deepEqual(
    names.map((name) => addRootnameToPath("parent/renamed/" + name, "root")),
    [
      "root/parent/renamed/front/logo.png",
      "root/parent/renamed/back/logo.png",
      "root/parent/renamed/logo.png",
    ]
  );
  assert.ok(uploadEntries.safeParse(names.map(row)).success);
  assert.ok(
    uploadEntries.safeParse([row("a".repeat(65) + "/photo.jpg", 0)]).success
  );
  assert.ok(!uploadEntries.safeParse([row("../photo.jpg", 0)]).success);
});

test("all colliding entries are flagged until renamed or removed", () => {
  const files = ["a+b.jpg", "a@b.jpg", "a b.jpg"]
    .map(normalizeFimidaraName)
    .map(row);
  const result = fileFormValidationSchema.safeParse({ files });
  assert.ok(!result.success);
  assert.deepEqual(
    result.error.issues.map((issue) => issue.path),
    files.map((_, i) => ["files", i, "name"])
  );
  files[1].name = "other.jpg";
  files.pop();
  assert.ok(fileFormValidationSchema.safeParse({ files }).success);
});

test("replacement keeps the destination and raw File for queued and existing entries", async () => {
  const file = Object.assign(
    new File(["hello"], "new.txt", { type: "text/plain" }),
    { uid: "new" }
  );
  for (const resourceId of [undefined, "existing"]) {
    const original = {
      ...row("sub/old.txt", 0),
      resourceId,
      mimetype: "image/png",
      encoding: "gzip",
    };
    const [updated] = uploadEntries.parse([
      { ...original, ...replacementFields(file) },
    ]);
    assert.equal(updated.name, original.name);
    assert.equal(updated.resourceId, resourceId);
    assert.equal(updated.file, file);
    assert.equal(updated.file.size, 5);
    assert.equal(await updated.file.text(), "hello");
    assert.equal(updated.mimetype, "text/plain");
    assert.equal(updated.encoding, undefined);
    assert.ok(
      !uploadEntries.safeParse([{ ...original, file: { file } }]).success
    );
  }
  assert.ok(
    uploadEntries.safeParse([{ ...row("file", 0), resourceId: "existing" }])
      .success
  );
});
