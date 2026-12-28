import assert from "node:assert/strict";
import test from "node:test";
import { currentRow, UploadBatch } from "./uploadBatch";
import type { SingleFileFormValue } from "./types";

function row(name: string): SingleFileFormValue {
  return {
    name,
    __localId: name,
    file: Object.assign(new File([name], name), { uid: name }),
  };
}

test("fast failure waits for slow transfer and resubmission skips successes", async () => {
  const batch = new UploadBatch();
  const rows = ["slow", "fail", "fast"].map(row);
  const calls: string[] = [];
  let finish!: () => void;
  const wait = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const attempt = async (entry: SingleFileFormValue) => {
    calls.push(entry.name);
    if (entry.name === "slow") await wait;
    if (entry.name === "fail") throw new Error("offline");
    entry.resourceId = entry.name;
  };
  const pending = batch.run(rows, attempt);
  const simultaneous = batch.run(rows, attempt);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(batch.busy, true);
  assert.equal(rows[2].resourceId, "fast");
  finish();
  assert.deepEqual(await pending, [rows[1]]);
  await simultaneous;
  assert.equal(batch.busy, false);
  await batch.run(rows, async (entry) => {
    calls.push(entry.name);
  });
  assert.deepEqual(calls, ["slow", "fail", "fast", "fail"]);
});

test("out-of-order results and delayed retries use stable row identity", () => {
  const [a, b, c] = ["a", "b", "c"].map(row);
  const rows = [a, b, c];
  rows.splice(0, 1);
  assert.equal(currentRow(rows, a), -1);
  for (const entry of [c, b]) {
    const index = currentRow(rows, entry);
    rows[index].resourceId = "id-" + entry.name;
  }
  assert.deepEqual(
    rows.map((r) => r.resourceId),
    ["id-b", "id-c"]
  );
  assert.equal(currentRow([{ ...c, name: "renamed" }], c), -1);
  assert.equal(currentRow([{ ...c, file: row("c").file }], c), -1);
});

test("explicit replacement uploads the selected file even with an existing resource ID", async () => {
  const batch = new UploadBatch();
  const entry = { ...row("new"), resourceId: "old" };
  const calls: string[] = [];
  const send = async (v: SingleFileFormValue) => {
    calls.push(v.name);
  };
  await batch.run([entry], send);
  await batch.run([entry], send, true);
  await batch.run([{ ...entry, file: undefined }], send, true);
  assert.deepEqual(calls, ["new"]);
});
