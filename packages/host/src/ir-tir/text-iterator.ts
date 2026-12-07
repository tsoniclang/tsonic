import type { HirCallableEndpoint, HirIteratorRead, HirIteratorResultArm } from "../ir-hir/contract.js";
import type { ItemNodeRef } from "../ids/contract.js";
import type { IteratorCallDecision, IteratorDecision } from "../ir-infer/contract.js";
import type { BindingVector } from "../ir-types/contract.js";
import type { TirRecordCodec, TirTextKernel } from "./text-layouts.js";
import { nullableWork, referenceWork, scalarWork, sequenceWork, unionRecord, withBindingOwner } from "./text-layouts.js";
import { lazyReader, literalReader, nullableReader, sequenceReader } from "./text-construction.js";

type Close = NonNullable<IteratorDecision["close"]>;
type Done = HirIteratorResultArm["done"];

export function iteratorCodecs(kernel: TirTextKernel, endpoint: TirRecordCodec<HirCallableEndpoint>,
  bindings: TirRecordCodec<BindingVector>, item: TirRecordCodec<ItemNodeRef>) {
  const { defineRecord, booleanReader, signatureReader, typeReader } = kernel;
  const call = defineRecord<IteratorCallDecision>("IteratorCallDecision", "IteratorCallDecision", null, "IteratorCallDecision", null, null, fields => fields
    .field("endpoint", "HirCallableEndpoint", value => endpoint.write(value.endpoint), lazyReader(() => endpoint.reader))
    .field("signature", "sig", value => referenceWork("sig", value.signature), signatureReader)
    .field("bindings", "BindingVector", value => withBindingOwner(bindings.write(value.bindings), value.endpoint.declaration), lazyReader(() => bindings.reader))
    .finish((endpoint, signature, bindings) => ({ endpoint, signature, bindings })));
  const close = defineRecord<Close>("IteratorCloseDecision", "IteratorCloseDecision", null, "IteratorCloseDecision", null, null, fields => fields
    .field("optional", "boolean", value => scalarWork("boolean", value.optional), booleanReader)
    .field("call", "IteratorCallDecision", value => call.write(value.call), lazyReader(() => call.reader))
    .finish((optional, call) => ({ optional, call })));
  const selectedRead = defineRecord<IteratorDecision["reads"][number]>("IteratorReadDecision", "IteratorReadDecision", null, "IteratorReadDecision", null, null, fields => fields
    .field("arm", "number", value => scalarWork("number", value.arm), kernel.numberReader)
    .field("member", "'done|'value", value => scalarWork("'done|'value", value.member), literalReader<"done" | "value">("'done|'value", ["done", "value"]))
    .field("getter", "?IteratorCallDecision", value => nullableWork(value.getter, entry => call.write(entry)), nullableReader(lazyReader(() => call.reader)))
    .finish((arm, member, getter) => ({ arm, member, getter })));
  const calls = defineRecord<IteratorDecision>("IteratorDecision", "IteratorDecision", null, "IteratorDecision", null, null, fields => fields
    .field("receiver", "t", value => referenceWork("t", value.receiver), typeReader)
    .field("acquire", "IteratorCallDecision", value => call.write(value.acquire), lazyReader(() => call.reader))
    .field("next", "IteratorCallDecision", value => call.write(value.next), lazyReader(() => call.reader))
    .field("reads", "[IteratorReadDecision]", value => sequenceWork("[IteratorReadDecision]", value.reads, row => selectedRead.write(row)),
      sequenceReader("[IteratorReadDecision]", lazyReader(() => selectedRead.reader)))
    .field("close", "?IteratorCloseDecision", value => nullableWork(value.close, entry => close.write(entry)), nullableReader(lazyReader(() => close.reader)))
    .finish((receiver, acquire, next, reads, close) => ({ receiver, acquire, next, reads, close })));
  const member = defineRecord<HirIteratorRead>("HirIteratorRead", "HirIteratorRead", null, "HirIteratorRead", null, null, fields => fields
    .field("declaration", "ItemNodeRef", value => item.write(value.declaration), lazyReader(() => item.reader))
    .field("type", "t", value => referenceWork("t", value.type), typeReader)
    .finish((declaration, type) => ({ declaration, type })));
  const absent = defineRecord<Extract<Done, { readonly kind: "absent" }>>("TirIteratorDone@absent", "TirIteratorDone",
    null, "TirIteratorDone", null, null, fields => fields
    .field("kind", "'absent", value => scalarWork("'absent", value.kind), literalReader<"absent">("'absent", ["absent"]))
    .finish(kind => ({ kind })));
  const read = defineRecord<Extract<Done, { readonly kind: "read" }>>("TirIteratorDone@read", "TirIteratorDone",
    null, "TirIteratorDone", null, null, fields => fields
    .field("kind", "'read", value => scalarWork("'read", value.kind), literalReader<"read">("'read", ["read"]))
    .field("member", "HirIteratorRead", value => member.write(value.member), lazyReader(() => member.reader))
    .field("optional", "boolean", value => scalarWork("boolean", value.optional), booleanReader)
    .finish((kind, member, optional) => ({ kind, member, optional })));
  const done = unionRecord<Done>("TirIteratorDone", value => value.kind === "absent" ? absent.write(value) : read.write(value),
    () => [absent.reader, read.reader]);
  const result = defineRecord<HirIteratorResultArm>("HirIteratorResultArm", "HirIteratorResultArm", null, "HirIteratorResultArm", null, null, fields => fields
    .field("type", "t", value => referenceWork("t", value.type), typeReader)
    .field("done", "TirIteratorDone", value => done.write(value.done), lazyReader(() => done.reader))
    .field("mayComplete", "boolean", value => scalarWork("boolean", value.mayComplete), booleanReader)
    .field("value", "?HirIteratorRead", value => nullableWork(value.value, entry => member.write(entry)), nullableReader(lazyReader(() => member.reader)))
    .finish((type, done, mayComplete, value) => ({ type, done, mayComplete, value })));
  return { calls, result };
}
