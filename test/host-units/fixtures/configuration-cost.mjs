import assert from "node:assert/strict";
import { InvocationAccount } from "../../../packages/host/dist/dataflow/account.js";
import { createAccount } from "../../../packages/host/dist/dataflow/index.js";
import { selectionCapture } from "../../../packages/host/dist/pipeline/capture-selection.js";

export function captureSelection(account, snapshot) {
  const capture = selectionCapture(account);
  const selected = capture.target(snapshot);
  return selected.kind === "complete" ? capture.finish(selected.value, snapshot, contributions => contributions.externalEntries) : selected;
}

export function configurationCost(input) {
  const account = createAccount(input.limits.dataflow);
  assert.equal(captureSelection(account, input.snapshot).kind, "complete");
  const { work, entries } = InvocationAccount.stateOf(account);
  return { work, entries };
}
