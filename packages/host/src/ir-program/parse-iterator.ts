import type { ItemNodeRef, SigId, TyId } from "../ids/contract.js";
import type { HirCallableEndpoint, HirIteratorRead, HirIteratorResultArm } from "../ir-hir/contract.js";
import type { IteratorCallDecision, IteratorDecision } from "../ir-infer/contract.js";
import type { ConversionDecision, TypedIteration } from "../ir-tir/contract.js";
import type { BindingVector } from "../ir-types/contract.js";
import { readHirCallableEndpointText } from "./parse-core.js";
import { readItemNodeRef } from "./parse-diagnostics.js";
import { readConversionDecisionText } from "./parse-tir.js";
import { readBindings } from "./parse-types.js";
import { acceptText, arrayText, atomicText, closeRecord, fieldText, nullableText, openRecord, readBoolean, readNumber, readSignatureId, readStringChoice, readTypeId } from "./parse-values.js";
import type { Cursor, RecordFields, TextStep } from "./parse-values.js";

type Close = NonNullable<IteratorDecision["close"]>;

function readCall<Root>(cursor: Cursor, finish: (value: IteratorCallDecision) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "IteratorCallDecision"), fields =>
    fieldText<HirCallableEndpoint, Root>(cursor, fields, "endpoint", readHirCallableEndpointText, endpoint =>
    fieldText<SigId, Root>(cursor, fields, "signature", (next, done) => atomicText(next, readSignatureId, done), signature =>
    fieldText<BindingVector, Root>(cursor, fields, "bindings", (next, done) => atomicText(next, readBindings, done), bindings =>
      atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ endpoint, signature, bindings }, finish))))));
}

function readClose<Root>(cursor: Cursor, finish: (value: Close) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "IteratorCloseDecision"), fields =>
    fieldText<boolean, Root>(cursor, fields, "optional", (next, done) => atomicText(next, readBoolean, done), optional =>
    fieldText<IteratorCallDecision, Root>(cursor, fields, "call", readCall, call =>
      atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ optional, call }, finish)))));
}

function readSelected<Root>(cursor: Cursor, finish: (value: IteratorDecision["reads"][number]) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "IteratorReadDecision"), fields =>
    fieldText<number, Root>(cursor, fields, "arm", (next, done) => atomicText(next, readNumber, done), arm =>
    fieldText<"done" | "value", Root>(cursor, fields, "member",
      (next, done) => atomicText(next, current => readStringChoice(current, ["done", "value"]), done), member =>
    fieldText<IteratorCallDecision | null, Root>(cursor, fields, "getter", (next, done) => nullableText(next, readCall, done), getter =>
      atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ arm, member, getter }, finish))))));
}

function readCalls<Root>(cursor: Cursor, finish: (value: IteratorDecision) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "IteratorDecision"), fields =>
    fieldText<TyId, Root>(cursor, fields, "receiver", (next, done) => atomicText(next, readTypeId, done), receiver =>
    fieldText<IteratorCallDecision, Root>(cursor, fields, "acquire", readCall, acquire =>
    fieldText<IteratorCallDecision, Root>(cursor, fields, "next", readCall, next =>
    fieldText<IteratorDecision["reads"], Root>(cursor, fields, "reads", (next, done) => arrayText(next, readSelected, done), reads =>
    fieldText<Close | null, Root>(cursor, fields, "close", (next, done) => nullableText(next, readClose, done), close =>
      atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ receiver, acquire, next, reads, close }, finish))))))));
}

function readIteratorMember<Root>(cursor: Cursor, finish: (value: HirIteratorRead) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "HirIteratorRead"), fields =>
    fieldText<ItemNodeRef, Root>(cursor, fields, "declaration", (next, done) => atomicText(next, readItemNodeRef, done), declaration =>
    fieldText<TyId, Root>(cursor, fields, "type", (next, done) => atomicText(next, readTypeId, done), type =>
      atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ declaration, type }, finish)))));
}

function readDone<Root>(cursor: Cursor, finish: (value: HirIteratorResultArm["done"]) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "TirIteratorDone"), fields =>
    fieldText<"absent" | "read", Root>(cursor, fields, "kind",
      (next, done) => atomicText(next, current => readStringChoice(current, ["absent", "read"]), done), kind =>
      kind === "absent" ? atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ kind }, finish))
        : fieldText<HirIteratorRead, Root>(cursor, fields, "member", readIteratorMember, member =>
          fieldText<boolean, Root>(cursor, fields, "optional", (next, done) => atomicText(next, readBoolean, done), optional =>
            atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ kind, member, optional }, finish))))));
}

function readResult<Root>(cursor: Cursor, finish: (value: HirIteratorResultArm) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "HirIteratorResultArm"), fields =>
    fieldText<TyId, Root>(cursor, fields, "type", (next, done) => atomicText(next, readTypeId, done), type =>
    fieldText<HirIteratorResultArm["done"], Root>(cursor, fields, "done", readDone, done =>
    fieldText<boolean, Root>(cursor, fields, "mayComplete", (next, done) => atomicText(next, readBoolean, done), mayComplete =>
    fieldText<HirIteratorRead | null, Root>(cursor, fields, "value", (next, done) => nullableText(next, readIteratorMember, done), value =>
      atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ type, done, mayComplete, value }, finish)))))));
}

export function readIteratorFields<Root>(cursor: Cursor, fields: RecordFields, finish: (value: TypedIteration) => TextStep<Root>): TextStep<Root> {
  return fieldText<IteratorDecision, Root>(cursor, fields, "calls", readCalls, calls =>
    fieldText<readonly HirIteratorResultArm[], Root>(cursor, fields, "results", (next, done) => arrayText(next, readResult, done), results =>
    fieldText<TyId, Root>(cursor, fields, "storage", (next, done) => atomicText(next, readTypeId, done), storage =>
    fieldText<ConversionDecision, Root>(cursor, fields, "conversion", readConversionDecisionText, conversion =>
      atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ role: "iterator", calls, results, storage, conversion }, finish))))));
}
