import type { ItemNodeRef, NodeId, SigId, TyId } from "../ids/contract.js";
import type { HirCallableEndpoint, HirConstructSelection } from "../ir-hir/contract.js";
import type { AppliedClassBase, ClassConstructionDecision, ConstructionExecution, ConstructorInvocation, InheritedConstructorStep, ParameterMapping } from "../ir-infer/contract.js";
import type { TirArgument, TirClassConstruction, TirClassConstructionStep, TirClassReceiver } from "../ir-tir/contract.js";
import type { BindingVector, BodyInstance } from "../ir-types/contract.js";
import { readHirCallableEndpointText } from "./parse-core.js";
import { readItemNodeRef } from "./parse-diagnostics.js";
import { readParameterMappingText } from "./parse-inference.js";
import { readClassReceiverText, readTirArgumentText } from "./parse-tir.js";
import { readBindings, readInstance } from "./parse-types.js";
import type { Cursor, RecordFields, TextStep } from "./parse-values.js";
import { acceptText, arrayText, atomicText, choice, closeRecord, delimiter, fieldText, openRecord,
  readNodeId, readNumber, readSignatureId, readStringChoice, readTypeId } from "./parse-values.js";

function readSelection<Root>(cursor: Cursor, finish: (value: HirConstructSelection) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "CheckedConstructor"), fields =>
    fieldText<ItemNodeRef, Root>(cursor, fields, "targetClass", (next, done) => atomicText(next, readItemNodeRef, done), targetClass =>
    fieldText<TyId, Root>(cursor, fields, "instance", (next, done) => atomicText(next, readTypeId, done), instance =>
    fieldText<SigId, Root>(cursor, fields, "offer", (next, done) => atomicText(next, readSignatureId, done), offer =>
    fieldText<SigId, Root>(cursor, fields, "originalSignature", (next, done) => atomicText(next, readSignatureId, done), originalSignature =>
    fieldText<ItemNodeRef, Root>(cursor, fields, "originalOwner", (next, done) => atomicText(next, readItemNodeRef, done), originalOwner =>
      atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ targetClass, instance, offer, originalSignature, originalOwner }, finish))))))));
}

function readBase<Root>(cursor: Cursor, finish: (value: AppliedClassBase) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "AppliedClassBase"), fields =>
    fieldText<TyId, Root>(cursor, fields, "instance", (next, done) => atomicText(next, readTypeId, done), instance =>
    fieldText<ItemNodeRef, Root>(cursor, fields, "declaration", (next, done) => atomicText(next, readItemNodeRef, done), declaration =>
    fieldText<NodeId, Root>(cursor, fields, "clause", (next, done) => atomicText(next, readNodeId, done), clause =>
    fieldText<NodeId, Root>(cursor, fields, "operand", (next, done) => atomicText(next, readNodeId, done), operand =>
    fieldText<TyId, Root>(cursor, fields, "base", (next, done) => atomicText(next, readTypeId, done), base =>
      atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ kind: "base", instance, declaration, clause, operand, base }, finish))))))));
}

function readInherited<Root>(cursor: Cursor, finish: (value: InheritedConstructorStep) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "InheritedConstructorStep"), fields =>
    fieldText<AppliedClassBase, Root>(cursor, fields, "heritage", readBase, heritage =>
    fieldText<BindingVector, Root>(cursor, fields, "bindings", (next, done) => atomicText(next, readBindings, done), bindings =>
      atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ heritage, bindings }, finish)))));
}

function readTarget<Root>(cursor: Cursor, finish: (value: ConstructorInvocation) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => choice(next, ["ImplicitConstructor", "DeclaredConstructor"]), label =>
    atomicText(cursor, next => delimiter(next, "("), () => {
      const fields: RecordFields = { given: new Set() };
      return fieldText<TyId, Root>(cursor, fields, "instance", (next, done) => atomicText(next, readTypeId, done), instance =>
        fieldText<TyId, Root>(cursor, fields, "receiver", (next, done) => atomicText(next, readTypeId, done), receiver =>
        fieldText<ItemNodeRef, Root>(cursor, fields, "owner", (next, done) => atomicText(next, readItemNodeRef, done), owner =>
        fieldText<BindingVector, Root>(cursor, fields, "bindings", (next, done) => atomicText(next, readBindings, done), bindings =>
        fieldText<readonly InheritedConstructorStep[], Root>(cursor, fields, "inherited", (next, done) => arrayText(next, readInherited, done), inherited =>
          label === "ImplicitConstructor" ? atomicText(cursor, next => closeRecord(next, fields), () =>
            acceptText({ kind: "implicit", instance, receiver, owner, bindings, inherited }, finish))
          : fieldText<HirCallableEndpoint, Root>(cursor, fields, "endpoint", readHirCallableEndpointText, endpoint =>
            fieldText<number, Root>(cursor, fields, "ordinal", (next, done) => atomicText(next, readNumber, done), ordinal =>
            fieldText<SigId, Root>(cursor, fields, "signature", (next, done) => atomicText(next, readSignatureId, done), signature =>
            fieldText<readonly ParameterMapping[], Root>(cursor, fields, "parameters", (next, done) => arrayText(next, readParameterMappingText, done), parameters =>
              atomicText(cursor, next => closeRecord(next, fields), () =>
                acceptText({ kind: "declared", instance, receiver, owner, bindings, inherited, endpoint, ordinal, signature, parameters }, finish)))))))))));
    }));
}

function readExecution<Root>(cursor: Cursor, finish: (value: ConstructionExecution) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => choice(next, ["ClassAllocation", "BaseInitialization"]), label =>
    atomicText(cursor, next => delimiter(next, "("), () => {
      const fields: RecordFields = { given: new Set() };
      return label === "ClassAllocation"
        ? fieldText<"abort" | "unwind", Root>(cursor, fields, "failure",
          (next, done) => atomicText(next, input => readStringChoice(input, ["abort", "unwind"]), done), failure =>
            atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ kind: "allocation", failure }, finish)))
        : fieldText<TyId, Root>(cursor, fields, "completion", (next, done) => atomicText(next, readTypeId, done), completion =>
          atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ kind: "base-initialization", completion }, finish)));
    }));
}

function readDecision<Root>(cursor: Cursor, finish: (value: ClassConstructionDecision) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "ClassConstruction"), fields =>
    fieldText<HirConstructSelection, Root>(cursor, fields, "selection", readSelection, selection =>
    fieldText<SigId, Root>(cursor, fields, "appliedSignature", (next, done) => atomicText(next, readSignatureId, done), appliedSignature =>
    fieldText<ConstructorInvocation, Root>(cursor, fields, "target", readTarget, target =>
    fieldText<ConstructionExecution, Root>(cursor, fields, "execution", readExecution, execution =>
    fieldText<"before-base" | "after-base", Root>(cursor, fields, "derivedFieldInitialization",
      (next, done) => atomicText(next, input => readStringChoice(input, ["before-base", "after-base"]), done), derivedFieldInitialization =>
        atomicText(cursor, next => closeRecord(next, fields), () =>
          acceptText({ selection, appliedSignature, target, execution, derivedFieldInitialization }, finish))))))));
}

function readStep<Root>(cursor: Cursor, finish: (value: TirClassConstructionStep) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => choice(next, ["InitializeField", "InvokeConstructor"]), label =>
    atomicText(cursor, next => delimiter(next, "("), () => {
      const fields: RecordFields = { given: new Set() };
      return label === "InitializeField" ? fieldText<ItemNodeRef, Root>(cursor, fields, "declaration", (next, done) => atomicText(next, readItemNodeRef, done), declaration =>
        fieldText<BodyInstance, Root>(cursor, fields, "initializer", (next, done) => atomicText(next, readInstance, done), initializer =>
          atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ kind: "initialize-field", declaration, initializer }, finish))))
        : fieldText<BodyInstance, Root>(cursor, fields, "instance", (next, done) => atomicText(next, readInstance, done), instance =>
          fieldText<number, Root>(cursor, fields, "provided", (next, done) => atomicText(next, readNumber, done), provided =>
            atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ kind: "invoke-constructor", execution: { instance, provided } }, finish))));
    }));
}

export function readClassConstructionText<Root>(cursor: Cursor, finish: (value: TirClassConstruction) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "TirClassConstruction"), fields =>
    fieldText<ClassConstructionDecision, Root>(cursor, fields, "decision", readDecision, decision =>
    fieldText<TirClassReceiver, Root>(cursor, fields, "receiver", readClassReceiverText, receiver =>
    fieldText<readonly TirArgument[], Root>(cursor, fields, "arguments", (next, done) => arrayText(next, readTirArgumentText, done), arguments_ =>
    fieldText<readonly TirClassConstructionStep[], Root>(cursor, fields, "steps", (next, done) => arrayText(next, readStep, done), steps =>
      atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ decision, receiver, arguments: arguments_, steps }, finish)))))));
}
