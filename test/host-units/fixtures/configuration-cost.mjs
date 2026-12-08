import assert from "node:assert/strict";
import { InvocationAccount } from "../../../packages/host/dist/dataflow/account.js";
import { createAccount } from "../../../packages/host/dist/dataflow/index.js";
import { captureSelection } from "../../../packages/host/dist/pipeline/capture-selection.js";

export function configurationCost(input) {
  const account = createAccount(input.limits.dataflow);
  assert.equal(captureSelection(account, input.snapshot).kind, "complete");
  const { work, entries } = InvocationAccount.stateOf(account);
  return { work, entries };
}
