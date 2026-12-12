import type { InvariantFailure } from "../diag/contract.js";
import { throwInvariant } from "../diag/index.js";
import type { ItemNodeRef, NodeId, RawTypeId, TyId } from "../ids/contract.js";
import type {
  CapturedFact, HirIteration, HirIterationAtom, HirIteratorCall, HirIteratorClose, HirIteratorExecution, HirIteratorRead,
  HirIteratorResultArm,
} from "../ir-hir/contract.js";
import { admitTypePublicationStep } from "../ir-types/index.js";
import { sameSource } from "./bindings.js";
import type {
  RawAtomicIteration, RawFact, RawIterationMechanism, RawIteratorCall, RawIteratorRead, RawIteratorResultArm, RawNodeRef,
  RawIterationSelection, RawProtocol, RawProtocolCapture, RawSynchronousIteratorExecution,
} from "./contract.js";
import type { ConversionResult, TypeConversion } from "./type-conversion.js";
import { convertRawType, signatureOf } from "./type-conversion.js";

type Selection<Value> = ConversionResult<Value> | Extract<CapturedFact<never>, { readonly kind: "unavailable" }>;

const invalidIteration: InvariantFailure = { owner: "front", query: null, origin: null,
  message: "A Checked iteration must retain its own actual captured source, operand and selection." };

function complete<Value>(value: Value): { readonly kind: "complete"; readonly value: Value } {
  return { kind: "complete", value };
}

function iterationType(conversion: TypeConversion, type: RawTypeId): Selection<TyId> {
  const converted = convertRawType(conversion, type);
  return converted.kind === "complete" ? complete(converted.value.type) : converted;
}

function item(conversion: TypeConversion, reference: RawNodeRef): Selection<ItemNodeRef> {
  const stop = admitTypePublicationStep(conversion.typeWork, 2, 1);
  if (stop !== null) return stop;
  return complete({ owner: conversion.deps.definitionOf(reference), node: reference.node });
}

function iteratorCall(conversion: TypeConversion, raw: RawIteratorCall): Selection<HirIteratorCall> {
  const stop = admitTypePublicationStep(conversion.typeWork, 4, 1);
  if (stop !== null) return stop;
  const member = item(conversion, raw.member);
  if (member.kind !== "complete") return member;
  const declaration = item(conversion, raw.declaration);
  if (declaration.kind !== "complete") return declaration;
  const signature = signatureOf(conversion, raw.signature);
  if (signature.kind !== "complete") return signature;
  const declaring = raw.declaringApplication;
  const application = declaring === null ? complete(null) : iterationType(conversion, declaring);
  return application.kind === "complete"
    ? complete({ member: member.value, declaration: declaration.value, signature: signature.value, declaringApplication: application.value })
    : application;
}

function iteratorRead(conversion: TypeConversion, raw: RawIteratorRead): Selection<HirIteratorRead> {
  const stop = admitTypePublicationStep(conversion.typeWork, 2, 1);
  if (stop !== null) return stop;
  const declaration = item(conversion, raw.declaration);
  if (declaration.kind !== "complete") return declaration;
  const type = iterationType(conversion, raw.type);
  return type.kind === "complete" ? complete({ declaration: declaration.value, type: type.value }) : type;
}

function resultArm(conversion: TypeConversion, raw: RawIteratorResultArm): Selection<HirIteratorResultArm> {
  const stop = admitTypePublicationStep(conversion.typeWork, 4, 1);
  if (stop !== null) return stop;
  const type = iterationType(conversion, raw.type);
  if (type.kind !== "complete") return type;
  const done = raw.done;
  const doneStop = admitTypePublicationStep(conversion.typeWork, 1, 1);
  if (doneStop !== null) return doneStop;
  let test: HirIteratorResultArm["done"];
  if (done.kind === "absent") test = { kind: "absent" };
  else {
    const readStop = admitTypePublicationStep(conversion.typeWork, 2);
    if (readStop !== null) return readStop;
    const member = iteratorRead(conversion, done.member);
    if (member.kind !== "complete") return member;
    test = { kind: "read", member: member.value, optional: done.optional };
  }
  const completeArm = raw.mayComplete;
  const selected = raw.value;
  const value = selected === null ? complete(null) : iteratorRead(conversion, selected);
  return value.kind === "complete" ? complete({ type: type.value, done: test, mayComplete: completeArm, value: value.value }) : value;
}

function iteratorClose(conversion: TypeConversion, raw: Extract<RawSynchronousIteratorExecution, { readonly kind: "selected" }>["close"]): Selection<HirIteratorClose> {
  const stop = admitTypePublicationStep(conversion.typeWork, 1, 1);
  if (stop !== null) return stop;
  const kind = raw.kind;
  if (kind === "none") return complete({ kind });
  const callStop = admitTypePublicationStep(conversion.typeWork);
  if (callStop !== null) return callStop;
  const call = iteratorCall(conversion, raw.call);
  return call.kind === "complete" ? complete({ kind, call: call.value }) : call;
}

function iteratorExecution(conversion: TypeConversion, raw: RawSynchronousIteratorExecution): Selection<HirIteratorExecution> {
  const stop = admitTypePublicationStep(conversion.typeWork, 1, 1);
  if (stop !== null) return stop;
  const kind = raw.kind;
  if (kind === "type-only") return complete({ kind });
  if (kind === "unavailable") {
    const roleStop = admitTypePublicationStep(conversion.typeWork);
    return roleStop === null ? complete({ kind, role: raw.role }) : roleStop;
  }
  const selectedStop = admitTypePublicationStep(conversion.typeWork, 4);
  if (selectedStop !== null) return selectedStop;
  const acquire = iteratorCall(conversion, raw.acquire);
  if (acquire.kind !== "complete") return acquire;
  const next = iteratorCall(conversion, raw.next);
  if (next.kind !== "complete") return next;
  const vectorStop = admitTypePublicationStep(conversion.typeWork, 1, 1);
  if (vectorStop !== null) return vectorStop;
  const arms = raw.resultArms;
  let resultArms: [HirIteratorResultArm, ...HirIteratorResultArm[]] | null = null;
  for (let index = 0; index < arms.length; index += 1) {
    const rowStop = admitTypePublicationStep(conversion.typeWork);
    if (rowStop !== null) return rowStop;
    const arm = arms[index];
    if (arm === undefined) return throwInvariant(invalidIteration);
    const result = resultArm(conversion, arm);
    if (result.kind !== "complete") return result;
    if (resultArms === null) resultArms = [result.value];
    else resultArms.push(result.value);
  }
  if (resultArms === null) return throwInvariant(invalidIteration);
  const close = iteratorClose(conversion, raw.close);
  return close.kind === "complete" ? complete({ kind, acquire: acquire.value, next: next.value, resultArms, close: close.value }) : close;
}

function iterationAtom(conversion: TypeConversion, raw: RawAtomicIteration): Selection<HirIterationAtom> {
  const stop = admitTypePublicationStep(conversion.typeWork, 2, 1);
  if (stop !== null) return stop;
  const kind = raw.kind;
  const source = iterationType(conversion, raw.source);
  if (source.kind !== "complete") return source;
  switch (kind) {
    case "synchronous-iterator-protocol": {
      const executionStop = admitTypePublicationStep(conversion.typeWork);
      if (executionStop !== null) return executionStop;
      const execution = iteratorExecution(conversion, raw.execution);
      return execution.kind === "complete" ? complete({ kind, source: source.value, execution: execution.value }) : execution;
    }
    case "array-like-index": {
      const elementStop = admitTypePublicationStep(conversion.typeWork);
      if (elementStop !== null) return elementStop;
      const indexedElement = iterationType(conversion, raw.indexedElement);
      return indexedElement.kind === "complete" ? complete({ kind, source: source.value, indexedElement: indexedElement.value }) : indexedElement;
    }
    case "string-code-points": case "string-code-unit-index": case "untyped-dynamic-iteration": return complete({ kind, source: source.value });
    default: return throwInvariant(invalidIteration);
  }
}

function iterationMechanism(conversion: TypeConversion, raw: RawIterationMechanism, form: "for-of" | "for-in"): Selection<HirIteration["mechanism"]> {
  const stop = admitTypePublicationStep(conversion.typeWork);
  if (stop !== null) return stop;
  const kind = raw.kind;
  if (kind === "property-key-enumeration") {
    if (form !== "for-in") return throwInvariant(invalidIteration);
    const retained = admitTypePublicationStep(conversion.typeWork, 0, 1);
    return retained ?? complete({ kind });
  }
  if (form !== "for-of") return throwInvariant(invalidIteration);
  if (kind !== "union") return iterationAtom(conversion, raw);
  const vectorStop = admitTypePublicationStep(conversion.typeWork, 1, 2);
  if (vectorStop !== null) return vectorStop;
  const offered = raw.alternatives;
  const alternatives: HirIterationAtom[] = [];
  for (let index = 0; index < offered.length; index += 1) {
    const rowStop = admitTypePublicationStep(conversion.typeWork);
    if (rowStop !== null) return rowStop;
    const row = offered[index];
    if (row === undefined) return throwInvariant(invalidIteration);
    const atom = iterationAtom(conversion, row);
    if (atom.kind !== "complete") return atom;
    alternatives.push(atom.value);
  }
  if (alternatives.length === 0) return throwInvariant(invalidIteration);
  return complete({ kind, alternatives });
}

function selectedIteration(conversion: TypeConversion, raw: Extract<RawProtocol, { readonly kind: "iteration" }>, subject: NodeId,
  form: "for-of" | "for-in"): Selection<HirIteration> {
  const stop = admitTypePublicationStep(conversion.typeWork, 2, 1);
  if (stop !== null) return stop;
  const selection = raw.selection;
  if (selection.kind === "unavailable") return selection;
  const fields = admitTypePublicationStep(conversion.typeWork, 3, 1);
  if (fields !== null) return fields;
  const value = selection.value;
  const iterable = iterationType(conversion, value.iterable);
  if (iterable.kind !== "complete") return iterable;
  const element = iterationType(conversion, value.element);
  if (element.kind !== "complete") return element;
  const mechanism = iterationMechanism(conversion, value.mechanism, form);
  return mechanism.kind === "complete" ? complete({ subject, iterable: iterable.value, element: element.value, mechanism: mechanism.value }) : mechanism;
}

export function lowerIteration<Value>(conversion: TypeConversion, indexes: ReadonlyMap<NodeId, RawProtocolCapture> | null,
  statement: NodeId, expression: NodeId, form: "for-of" | "for-in", receiver: () => RawFact<RawTypeId> | undefined,
  finish: (iteration: CapturedFact<HirIteration>, original: RawIterationSelection | null) => ConversionResult<Value>,
): ConversionResult<Value> {
  const stop = admitTypePublicationStep(conversion.typeWork, 2, 1);
  if (stop !== null) return stop;
  const row = indexes?.get(statement);
  if (row === undefined) {
    const source = receiver();
    return source?.kind === "unavailable" ? finish(source, null) : throwInvariant(invalidIteration);
  }
  const receipt = row.fact;
  if (receipt.kind === "unavailable") return finish(receipt, null);
  const raw = receipt.value;
  if (raw?.kind !== "iteration") return throwInvariant(invalidIteration);
  const identity = admitTypePublicationStep(conversion.typeWork, 3);
  if (identity !== null) return identity;
  const module = conversion.raw.module;
  if (raw.form !== form || !sameSource(raw.occurrence, { module, node: statement }) ||
    !sameSource(raw.operand, { module, node: expression })) return throwInvariant(invalidIteration);
  const result = selectedIteration(conversion, raw, expression, form);
  if (result.kind === "unavailable") return finish(result, null);
  return result.kind === "complete" && raw.selection.kind === "available"
    ? finish({ kind: "available", value: result.value }, raw.selection.value)
    : result.kind === "complete" ? throwInvariant(invalidIteration) : result;
}
