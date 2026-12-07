import type { HirCallableEndpoint, HirIteratorRead, HirIteratorResultArm } from "../ir-hir/contract.js";
import type { ItemNodeRef } from "../ids/contract.js";
import type { IteratorCallDecision, IteratorDecision } from "../ir-infer/contract.js";
import type { BindingVector } from "../ir-types/contract.js";
import type { TirRecordVisitPlan, TirVisitKernel } from "./visit-layouts.js";
import { nullableWork, referenceWork, scalarWork, sequenceWork, unionRecord, withBindingOwner } from "./visit-layouts.js";

type Close = NonNullable<IteratorDecision["close"]>;
type Done = HirIteratorResultArm["done"];

export function iteratorCodecs(kernel: TirVisitKernel, endpoint: TirRecordVisitPlan<HirCallableEndpoint>,
  bindings: TirRecordVisitPlan<BindingVector>, item: TirRecordVisitPlan<ItemNodeRef>) {
  const { defineRecord } = kernel;
  const call = defineRecord<IteratorCallDecision>("IteratorCallDecision", "IteratorCallDecision", null, null, fields => fields
    .field("endpoint", value => endpoint.write(value.endpoint))
    .field("signature", value => referenceWork("sig", value.signature))
    .field("bindings", value => withBindingOwner(bindings.write(value.bindings), value.endpoint.declaration))
    .finish());
  const close = defineRecord<Close>("IteratorCloseDecision", "IteratorCloseDecision", null, null, fields => fields
    .field("optional", value => scalarWork("boolean", value.optional))
    .field("call", value => call.write(value.call))
    .finish());
  const selectedRead = defineRecord<IteratorDecision["reads"][number]>("IteratorReadDecision", "IteratorReadDecision", null, null, fields => fields
    .field("arm", value => scalarWork("number", value.arm))
    .field("member", value => scalarWork("'done|'value", value.member))
    .field("getter", value => nullableWork(value.getter, entry => call.write(entry)))
    .finish());
  const calls = defineRecord<IteratorDecision>("IteratorDecision", "IteratorDecision", null, null, fields => fields
    .field("receiver", value => referenceWork("t", value.receiver))
    .field("acquire", value => call.write(value.acquire))
    .field("next", value => call.write(value.next))
    .field("reads", value => sequenceWork("[IteratorReadDecision]", value.reads, row => selectedRead.write(row)))
    .field("close", value => nullableWork(value.close, entry => close.write(entry)))
    .finish());
  const member = defineRecord<HirIteratorRead>("HirIteratorRead", "HirIteratorRead", null, null, fields => fields
    .field("declaration", value => item.write(value.declaration))
    .field("type", value => referenceWork("t", value.type))
    .finish());
  const absent = defineRecord<Extract<Done, { readonly kind: "absent" }>>("TirIteratorDone",
    "TirIteratorDone", null, null, fields => fields
    .field("kind", value => scalarWork("'absent", value.kind))
    .finish());
  const read = defineRecord<Extract<Done, { readonly kind: "read" }>>("TirIteratorDone",
    "TirIteratorDone", null, null, fields => fields
    .field("kind", value => scalarWork("'read", value.kind))
    .field("member", value => member.write(value.member))
    .field("optional", value => scalarWork("boolean", value.optional))
    .finish());
  const done = unionRecord<Done>(value => value.kind === "absent" ? absent.write(value) : read.write(value));
  const result = defineRecord<HirIteratorResultArm>("HirIteratorResultArm", "HirIteratorResultArm", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("done", value => done.write(value.done))
    .field("mayComplete", value => scalarWork("boolean", value.mayComplete))
    .field("value", value => nullableWork(value.value, entry => member.write(entry)))
    .finish());
  return { calls, result };
}
