import type { HirIteratorRead, HirIteratorResultArm } from "../ir-hir/contract.js";
import type { IteratorCallDecision, IteratorDecision } from "../ir-infer/contract.js";
import { textHirCallableEndpoint } from "./text-core.js";
import { textBindingVector } from "./text-types.js";
import { boolean, deferred, field, numeric, numericIdentity, record, sequence, text, textItemNodeRef, token } from "./text-values.js";
import type { TextWork } from "./text-values.js";

function textCall(value: IteratorCallDecision): TextWork {
  return deferred(value, () => record("IteratorCallDecision", [
    field("endpoint", textHirCallableEndpoint(value.endpoint)),
    field("signature", numericIdentity("sig", value.signature)),
    field("bindings", textBindingVector(value.bindings)),
  ]));
}

export function textIteratorCalls(value: IteratorDecision): TextWork {
  return deferred(value, () => record("IteratorDecision", [
    field("receiver", numericIdentity("t", value.receiver)),
    field("acquire", textCall(value.acquire)),
    field("next", textCall(value.next)),
    field("reads", sequence(value.reads, row => deferred(row, () => record("IteratorReadDecision", [
      field("arm", numeric(row.arm)), field("member", text(row.member)),
      field("getter", row.getter === null ? token("null") : textCall(row.getter)),
    ])))),
    field("close", value.close === null ? token("null") : textClose(value.close)),
  ]));
}

function textClose(value: NonNullable<IteratorDecision["close"]>): TextWork {
  return deferred(value, () => record("IteratorCloseDecision", [field("optional", boolean(value.optional)), field("call", textCall(value.call))]));
}

function textRead(value: HirIteratorRead): TextWork {
  return deferred(value, () => record("HirIteratorRead", [
    field("declaration", textItemNodeRef(value.declaration)), field("type", numericIdentity("t", value.type)),
  ]));
}

function textDone(done: HirIteratorResultArm["done"]): TextWork {
  return deferred(done, () => record("TirIteratorDone", done.kind === "absent" ? [field("kind", text(done.kind))]
    : [field("kind", text(done.kind)), field("member", textRead(done.member)), field("optional", boolean(done.optional))]));
}

export function textIteratorResult(value: HirIteratorResultArm): TextWork {
  return deferred(value, () => record("HirIteratorResultArm", [
    field("type", numericIdentity("t", value.type)), field("done", textDone(value.done)),
    field("mayComplete", boolean(value.mayComplete)), field("value", value.value === null ? token("null") : textRead(value.value)),
  ]));
}
