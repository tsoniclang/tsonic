import type { DefId, BodyId, ItemNodeRef, NodeId, NodeRef, LocalId, TyId, SigId, SourceNodeRef, LocalRef } from "../ids/contract.js";
import type { BindingVector, ArtifactBindings, BodyInstance, TypeEvidence } from "../ir-types/contract.js";
import type { ImportTarget, HirLexicalScope } from "../ir-hir/contract.js";
import type { BodyCaptureRow, FlowRole, EmbeddingDecision, MemberDecision, ApplicationDecision, OperationDecision, OperationIdentity, DeferredDecision, RefinementDecision } from "../ir-infer/contract.js";
import type { BackedConversionIdentity, ConversionIdentity, ForwardedFormalResult, TypedOperationOf, TypedOperation, TirResolution, ResolvedCallee, MemberSelection, TirArgument, TirRestPart, TirApplication, TirProtocolStep, TirProtocol, TirSelection, TirDemand, ConversionDecision, TypedValue, TargetAccess, TirLocal, TirBody } from "../ir-tir/contract.js";
import type { Cursor, RecordFields, TextReader, TextStep } from "./parse-values.js";
import type { TirAccessorApplication, TirBodyRoot, TirClassReceiver, TirEnumResolution, TirFormal, TirIndirectCallee, TirOrdinaryApplication, TirVirtualCallee } from "../ir-tir/contract.js";
import type { ChapterReadPorts, SyntaxValue } from "./parse-syntax-values.js";
import { delimiter, readString, readNumber, choice, readBoolean, readStringChoice, readSignatureId, openRecord, closeRecord, readDefinitionId, readBodyId, readTypeId, readNodeId, readLocalId, acceptText, atomicText, fieldText, nullableText, arrayText } from "./parse-values.js";
import { readTypeEvidenceText, readBindings, readArtifactBindings, readInstance } from "./parse-types.js";
import { readItemNodeRef, readSourceNodeRef, readNodeRef, readLocalRef } from "./parse-diagnostics.js";
import { readHirLexicalScopeText, readImportTargetText } from "./parse-core.js";
import { readBodyCaptureRowText, readDeferredDecisionText, readEmbeddingDecisionText, readMemberDecisionText, readApplicationDecisionText, readBackedIdentityText, readConversionIdentityText, readOperationDecisionWith, readOperationIdentityText, readRefinementDecisionText } from "./parse-inference.js";
import { resolveSyntaxValue, finishSyntaxRecord, readSyntaxReference } from "./parse-syntax-values.js";

export function readConversionDecisionText<Root>(cursor: Cursor, finish: (value: ConversionDecision) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => choice(next, ["identity","convert","backed-convert","deferred"]), label =>
    atomicText(cursor, next => delimiter(next, "("), () => {
      const fields: RecordFields = { given: new Set<string>() };
      switch (label) {
        case "identity":
          return atomicText(cursor, next => closeRecord(next, fields), () =>
      acceptText({ kind: label }, finish));
        case "convert":
          return fieldText<FlowRole, Root>(cursor, fields, "role", (next, done) => atomicText(next, cursor => readStringChoice(cursor, ["initialization","assignment","argument","return","receiver","yield","member-write"]), done), roleValue =>
    fieldText<TypedOperationOf<ConversionIdentity>, Root>(cursor, fields, "operation",
      (next, done) => readTypedOperationWith(next, readConversionIdentityText, done), operationValue =>
      atomicText(cursor, next => closeRecord(next, fields), () =>
          acceptText({ kind: label, role: roleValue, operation: operationValue }, finish))));
        case "backed-convert":
          return fieldText<FlowRole, Root>(cursor, fields, "role", (next, done) => atomicText(next, cursor => readStringChoice(cursor, ["initialization","assignment","argument","return","receiver","yield","member-write"]), done), roleValue =>
    fieldText<EmbeddingDecision, Root>(cursor, fields, "embedding", readEmbeddingDecisionText, embeddingValue =>
      fieldText<TypedOperationOf<BackedConversionIdentity>, Root>(cursor, fields, "operation",
        (next, done) => readTypedOperationWith(next, readBackedIdentityText, done), operationValue =>
        atomicText(cursor, next => closeRecord(next, fields), () =>
            acceptText({ kind: label, role: roleValue, embedding: embeddingValue, operation: operationValue }, finish)))));
        case "deferred":
          return fieldText<DeferredDecision, Root>(cursor, fields, "deferred", readDeferredDecisionText, deferredValue =>
    atomicText(cursor, next => closeRecord(next, fields), () =>
        acceptText({ kind: label, deferred: deferredValue }, finish)));
      }
    }));
}

export function readTirDemandText<Root>(cursor: Cursor, finish: (value: TirDemand) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => choice(next, ["always","selected","never"]), label =>
    atomicText(cursor, next => delimiter(next, "("), () => {
      const fields: RecordFields = { given: new Set<string>() };
      switch (label) {
        case "always":
          return atomicText(cursor, next => closeRecord(next, fields), () =>
      acceptText({ kind: label }, finish));
        case "selected":
          return fieldText<NodeId, Root>(cursor, fields, "control", (next, done) => atomicText(next, readNodeId, done), controlValue =>
    fieldText<"true" | "false" | "present" | "absent", Root>(cursor, fields, "when", (next, done) => atomicText(next, cursor => readStringChoice(cursor, ["true","false","present","absent"]), done), whenValue =>
      atomicText(cursor, next => closeRecord(next, fields), () =>
          acceptText({ kind: label, control: controlValue, when: whenValue }, finish))));
        case "never":
          return fieldText<NodeId, Root>(cursor, fields, "control", (next, done) => atomicText(next, readNodeId, done), controlValue =>
    atomicText(cursor, next => closeRecord(next, fields), () =>
        acceptText({ kind: label, control: controlValue }, finish)));
      }
    }));
}

function readEnumResolutionFields<Root>(cursor: Cursor, fields: RecordFields, finish: (value: TirEnumResolution) => TextStep<Root>): TextStep<Root> {
  return fieldText<ItemNodeRef, Root>(cursor, fields, "declaration", (next, done) => atomicText(next, readItemNodeRef, done), declaration =>
    fieldText<ArtifactBindings, Root>(cursor, fields, "bindings", (next, done) => atomicText(next, readArtifactBindings, done), bindings =>
      fieldText<readonly SourceNodeRef[], Root>(cursor, fields, "aliases",
        (next, done) => arrayText(next, (entry, accept) => atomicText(entry, readSourceNodeRef, accept), done), aliases =>
          atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ kind: "enum-member", declaration, bindings, aliases }, finish)))));
}

export function readEnumResolutionText<Root>(cursor: Cursor, finish: (value: TirEnumResolution) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "enum-member"), fields => readEnumResolutionFields(cursor, fields, finish));
}

export function readTirResolutionText<Root>(cursor: Cursor, finish: (value: TirResolution) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => choice(next, ["local","definition","static","enum-member","initializer-constant","layout-descriptor","module","error","intrinsic-value"]), label =>
    atomicText(cursor, next => delimiter(next, "("), () => {
      const fields: RecordFields = { given: new Set<string>() };
      switch (label) {
        case "intrinsic-value":
          return fieldText<"undefined", Root>(cursor, fields, "intrinsic",
            (next, done) => atomicText(next, value => readStringChoice(value, ["undefined"]), done), intrinsic =>
              atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ kind: label, intrinsic }, finish)));
        case "local":
          return fieldText<LocalRef, Root>(cursor, fields, "local", (next, done) => atomicText(next, readLocalRef, done), localValue =>
    atomicText(cursor, next => closeRecord(next, fields), () =>
        acceptText({ kind: label, local: localValue }, finish)));
        case "definition":
          return fieldText<DefId, Root>(cursor, fields, "definition", (next, done) => atomicText(next, readDefinitionId, done), definitionValue =>
    fieldText<readonly SourceNodeRef[], Root>(cursor, fields, "aliases", (next, done) => arrayText(next, (next, done) => atomicText(next, readSourceNodeRef, done), done), aliasesValue =>
      atomicText(cursor, next => closeRecord(next, fields), () =>
          acceptText({ kind: label, definition: definitionValue, aliases: aliasesValue }, finish))));
        case "static":
          return fieldText<ItemNodeRef, Root>(cursor, fields, "declaration", (next, done) => atomicText(next, readItemNodeRef, done), declaration =>
            fieldText<readonly SourceNodeRef[], Root>(cursor, fields, "aliases",
              (next, done) => arrayText(next, (entry, accept) => atomicText(entry, readSourceNodeRef, accept), done), aliases =>
                atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ kind: label, declaration, aliases }, finish))));
        case "enum-member":
          return readEnumResolutionFields(cursor, fields, finish);
        case "initializer-constant":
          return fieldText<ItemNodeRef, Root>(cursor, fields, "declaration", (next, done) => atomicText(next, readItemNodeRef, done), declaration =>
            fieldText<readonly SourceNodeRef[], Root>(cursor, fields, "aliases",
              (next, done) => arrayText(next, (entry, accept) => atomicText(entry, readSourceNodeRef, accept), done), aliases =>
                fieldText<BodyInstance, Root>(cursor, fields, "initializer", (next, done) => atomicText(next, readInstance, done), initializer =>
                  atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ kind: label, declaration, aliases, initializer }, finish)))));
        case "layout-descriptor":
          return fieldText<SourceNodeRef, Root>(cursor, fields, "descriptor", (next, done) => atomicText(next, readSourceNodeRef, done), descriptor =>
            atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ kind: label, descriptor }, finish)));
        case "module":
          return fieldText<ImportTarget, Root>(cursor, fields, "target", readImportTargetText, targetValue =>
    atomicText(cursor, next => closeRecord(next, fields), () =>
        acceptText({ kind: label, target: targetValue }, finish)));
        case "error":
          return fieldText<number, Root>(cursor, fields, "diagnostic", (next, done) => atomicText(next, readNumber, done), diagnosticValue =>
    atomicText(cursor, next => closeRecord(next, fields), () =>
        acceptText({ kind: label, diagnostic: diagnosticValue }, finish)));
      }
    }));
}

export function readTargetAccessText<Root>(cursor: Cursor, finish: (value: TargetAccess) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => choice(next, ["write","read-write"]), label =>
    atomicText(cursor, next => delimiter(next, "("), () => {
      const fields: RecordFields = { given: new Set<string>() };
      switch (label) {
        case "write":
          return fieldText<TyId, Root>(cursor, fields, "storage", (next, done) => atomicText(next, readTypeId, done), storageValue =>
    atomicText(cursor, next => closeRecord(next, fields), () =>
        acceptText({ kind: label, storage: storageValue }, finish)));
        case "read-write":
          return fieldText<TyId, Root>(cursor, fields, "storage", (next, done) => atomicText(next, readTypeId, done), storageValue =>
    fieldText<TyId, Root>(cursor, fields, "read", (next, done) => atomicText(next, readTypeId, done), readValue =>
      fieldText<RefinementDecision | null, Root>(cursor, fields, "narrowing", (next, done) => nullableText(next, readRefinementDecisionText, done), narrowingValue =>
        fieldText<number | null, Root>(cursor, fields, "evidenceIndex", (next, done) => nullableText(next, (next, done) => atomicText(next, readNumber, done), done), evidenceIndexValue =>
          atomicText(cursor, next => closeRecord(next, fields), () =>
              acceptText({ kind: label, storage: storageValue, read: readValue, narrowing: narrowingValue, evidenceIndex: evidenceIndexValue }, finish))))));
      }
    }));
}

function readDirectReceiver<Root>(cursor: Cursor, finish: (value: NonNullable<TirOrdinaryApplication["receiver"]>) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => choice(next, ["ClassCallQualifier", "BoundCallReceiver"]), label =>
    atomicText(cursor, next => delimiter(next, "("), () => {
      const fields: RecordFields = { given: new Set<string>() };
      return fieldText<NodeId, Root>(cursor, fields, "node", (next, done) => atomicText(next, readNodeId, done), node =>
        label === "BoundCallReceiver" ? fieldText<TyId, Root>(cursor, fields, "carrier", (next, done) => atomicText(next, readTypeId, done),
          carrier => atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ kind: "bound", node, carrier }, finish)))
        : fieldText<NodeId | null, Root>(cursor, fields, "sequenceTerminal",
        (next, done) => nullableText(next, (next, done) => atomicText(next, readNodeId, done), done), sequenceTerminal =>
        atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ node, sequenceTerminal }, finish))));
    }));
}

export function readVirtualCalleeText<Root>(cursor: Cursor, finish: (value: TirVirtualCallee) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "TirVirtualCallee"), fields =>
    fieldText<ApplicationDecision, Root>(cursor, fields, "decision", readApplicationDecisionText, decision =>
      fieldText<NodeId, Root>(cursor, fields, "receiver", (next, done) => atomicText(next, readNodeId, done), receiver =>
        fieldText<TyId, Root>(cursor, fields, "carrier", (next, done) => atomicText(next, readTypeId, done), carrier =>
          atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ decision, receiver, carrier }, finish))))));
}

export function readIndirectCalleeText<Root>(cursor: Cursor, finish: (value: TirIndirectCallee) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "TirIndirectCallee"), fields =>
    fieldText<ApplicationDecision, Root>(cursor, fields, "decision", readApplicationDecisionText, decision =>
      fieldText<NodeId, Root>(cursor, fields, "operand", (next, done) => atomicText(next, readNodeId, done), operand =>
        atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ decision, operand }, finish)))));
}

export function readTirApplicationText<Root>(cursor: Cursor, finish: (value: TirApplication) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => choice(next, ["TirApplication", "TirVirtualApplication", "TirIndirectApplication"]), kind =>
    atomicText(cursor, next => delimiter(next, "("), () => {
      const fields: RecordFields = { given: new Set<string>() };
      const arguments_ = (done: (value: readonly TirArgument[]) => TextStep<Root>) =>
        fieldText<readonly TirArgument[], Root>(cursor, fields, "arguments", (next, accept) => arrayText(next, readTirArgumentText, accept), value =>
          atomicText(cursor, next => closeRecord(next, fields), () => done(value)));
      if (kind === "TirIndirectApplication") return fieldText<TirIndirectCallee, Root>(cursor, fields, "callee", readIndirectCalleeText, callee =>
        arguments_(arguments_ => acceptText({ kind: "indirect", callee, arguments: arguments_ }, finish)));
      return kind === "TirVirtualApplication"
        ? fieldText<TirVirtualCallee, Root>(cursor, fields, "callee", readVirtualCalleeText, callee =>
          arguments_(arguments_ => acceptText({ kind: "virtual", callee, arguments: arguments_ }, finish)))
        : fieldText<ResolvedCallee, Root>(cursor, fields, "callee", readResolvedCalleeText, callee =>
          fieldText<TirOrdinaryApplication["receiver"], Root>(cursor, fields, "receiver",
            (next, done) => nullableText(next, readDirectReceiver, done), receiver =>
              arguments_(arguments_ => acceptText({ callee, receiver, arguments: arguments_ }, finish))));
    }));
}

export function readTirProtocolText<Root>(cursor: Cursor, finish: (value: TirProtocol) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => choice(next, ["iterate","spread","await","yield","delegate","dispose"]), label =>
    atomicText(cursor, next => delimiter(next, "("), () => {
      const fields: RecordFields = { given: new Set<string>() };
      return fieldText<boolean, Root>(cursor, fields, "asynchronous", (next, done) => atomicText(next, readBoolean, done), asynchronousValue =>
    fieldText<readonly (TirProtocolStep)[], Root>(cursor, fields, "steps", (next, done) => arrayText(next, readTirProtocolStepText, done), stepsValue =>
      fieldText<TyId, Root>(cursor, fields, "value", (next, done) => atomicText(next, readTypeId, done), valueValue =>
        fieldText<TyId, Root>(cursor, fields, "completion", (next, done) => atomicText(next, readTypeId, done), completionValue =>
          fieldText<TyId | null, Root>(cursor, fields, "sent", (next, done) => nullableText(next, (next, done) => atomicText(next, readTypeId, done), done), sentValue =>
            fieldText<TyId, Root>(cursor, fields, "thrown", (next, done) => atomicText(next, readTypeId, done), thrownValue =>
              atomicText(cursor, next => closeRecord(next, fields), () =>
                  acceptText({ kind: label, asynchronous: asynchronousValue, steps: stepsValue, value: valueValue, completion: completionValue, sent: sentValue, thrown: thrownValue }, finish))))))));
    }));
}

export function readTypedOperationText<Root>(cursor: Cursor, finish: (value: TypedOperation) => TextStep<Root>): TextStep<Root> {
  return readTypedOperationWith(cursor, readOperationIdentityText, finish);
}

function readTypedOperationWith<Identity extends OperationIdentity, Root>(
  cursor: Cursor, readIdentity: TextReader<Identity>, finish: (value: TypedOperationOf<Identity>) => TextStep<Root>,
): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "TypedOperation"), fields =>
    fieldText<OperationDecision & { readonly operation: Identity }, Root>(cursor, fields, "decision",
      (next, done) => readOperationDecisionWith(next, readIdentity, done), decisionValue =>
    fieldText<NodeId | null, Root>(cursor, fields, "permissionScope", (next, done) => nullableText(next, (next, done) => atomicText(next, readNodeId, done), done), permissionScopeValue =>
      atomicText(cursor, next => closeRecord(next, fields), () =>
          acceptText({ decision: decisionValue, permissionScope: permissionScopeValue }, finish)))));
}

export function readTirSelectionText<Root>(cursor: Cursor, finish: (value: TirSelection) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => choice(next, ["conditional","and","or","coalesce"]), label =>
    atomicText(cursor, next => delimiter(next, "("), () => {
      const fields: RecordFields = { given: new Set<string>() };
      switch (label) {
        case "conditional":
          return fieldText<NodeId, Root>(cursor, fields, "control", (next, done) => atomicText(next, readNodeId, done), controlValue =>
    fieldText<NodeId, Root>(cursor, fields, "whenTrue", (next, done) => atomicText(next, readNodeId, done), whenTrueValue =>
      fieldText<NodeId, Root>(cursor, fields, "whenFalse", (next, done) => atomicText(next, readNodeId, done), whenFalseValue =>
        fieldText<"true" | "false" | "dynamic", Root>(cursor, fields, "disposition", (next, done) => atomicText(next, cursor => readStringChoice(cursor, ["true","false","dynamic"]), done), dispositionValue =>
          atomicText(cursor, next => closeRecord(next, fields), () =>
              acceptText({ kind: label, control: controlValue, whenTrue: whenTrueValue, whenFalse: whenFalseValue, disposition: dispositionValue }, finish))))));
        case "and":
        case "or":
        case "coalesce":
          return fieldText<NodeId, Root>(cursor, fields, "control", (next, done) => atomicText(next, readNodeId, done), controlValue =>
    fieldText<NodeId, Root>(cursor, fields, "right", (next, done) => atomicText(next, readNodeId, done), rightValue =>
      fieldText<"left" | "right" | "dynamic", Root>(cursor, fields, "disposition", (next, done) => atomicText(next, cursor => readStringChoice(cursor, ["left","right","dynamic"]), done), dispositionValue =>
        atomicText(cursor, next => closeRecord(next, fields), () =>
            acceptText({ kind: label, control: controlValue, right: rightValue, disposition: dispositionValue }, finish)))));
      }
    }));
}

function readAccessorApplicationText<Root>(cursor: Cursor, finish: (value: TirAccessorApplication) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "TirAccessorApplication"), fields =>
    fieldText<SigId, Root>(cursor, fields, "signature", (next, done) => atomicText(next, readSignatureId, done), signature =>
      fieldText<BindingVector, Root>(cursor, fields, "bindings", (next, done) => atomicText(next, readBindings, done), bindings =>
        atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ signature, bindings }, finish)))));
}

export function readMemberSelectionText<Root>(cursor: Cursor, finish: (value: MemberSelection) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "MemberSelection"), fields =>
    fieldText<MemberDecision, Root>(cursor, fields, "decision", readMemberDecisionText, decisionValue =>
    fieldText<TirAccessorApplication | null, Root>(cursor, fields, "getter", (next, done) => nullableText(next, readAccessorApplicationText, done), getterValue =>
      fieldText<TirAccessorApplication | null, Root>(cursor, fields, "setter", (next, done) => nullableText(next, readAccessorApplicationText, done), setterValue =>
        atomicText(cursor, next => closeRecord(next, fields), () =>
            acceptText({ decision: decisionValue, getter: getterValue, setter: setterValue }, finish))))));
}

export function readResolvedCalleeText<Root>(cursor: Cursor, finish: (value: ResolvedCallee) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => choice(next, ["ResolvedCallee", "ForwardedCallee"]), label =>
    atomicText(cursor, next => delimiter(next, "("), () => {
      const fields: RecordFields = { given: new Set<string>() };
      return fieldText<ApplicationDecision, Root>(cursor, fields, "decision", readApplicationDecisionText, decision =>
        label === "ForwardedCallee"
          ? fieldText<BodyInstance, Root>(cursor, fields, "activation", (next, done) => atomicText(next, readInstance, done), activation =>
            fieldText<ForwardedFormalResult, Root>(cursor, fields, "forwarding", readForwardedFormalText, forwarding =>
              atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ decision, activation, forwarding }, finish))))
          : fieldText<BodyInstance | null, Root>(cursor, fields, "activation",
            (next, done) => nullableText(next, (next, done) => atomicText(next, readInstance, done), done), activation =>
              atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ decision, activation }, finish))));
    }));
}

function readForwardedFormalText<Root>(cursor: Cursor, finish: (value: ForwardedFormalResult) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "ForwardedFormalResult"), fields =>
    fieldText<DefId, Root>(cursor, fields, "formal", (next, done) => atomicText(next, readDefinitionId, done), formal =>
      fieldText<LocalRef, Root>(cursor, fields, "local", (next, done) => atomicText(next, readLocalRef, done), local =>
        fieldText<NodeRef, Root>(cursor, fields, "read", (next, done) => atomicText(next, readNodeRef, done), read =>
          fieldText<NodeRef, Root>(cursor, fields, "returned", (next, done) => atomicText(next, readNodeRef, done), returned =>
            fieldText<TyId, Root>(cursor, fields, "physical", (next, done) => atomicText(next, readTypeId, done), physical =>
              atomicText(cursor, next => closeRecord(next, fields), () =>
                acceptText({ formal, local, read, returned, physical }, finish))))))));
}

export function readTirArgumentText<Root>(cursor: Cursor, finish: (value: TirArgument) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => choice(next, ["provided","omitted","rest"]), label =>
    atomicText(cursor, next => delimiter(next, "("), () => {
      const fields: RecordFields = { given: new Set<string>() };
      switch (label) {
        case "provided":
          return fieldText<number, Root>(cursor, fields, "parameter", (next, done) => atomicText(next, readNumber, done), parameterValue =>
    fieldText<NodeId, Root>(cursor, fields, "expression", (next, done) => atomicText(next, readNodeId, done), expressionValue =>
      atomicText(cursor, next => closeRecord(next, fields), () =>
          acceptText({ kind: label, parameter: parameterValue, expression: expressionValue }, finish))));
        case "omitted":
          return fieldText<number, Root>(cursor, fields, "parameter", (next, done) => atomicText(next, readNumber, done), parameterValue =>
    fieldText<{ readonly kind: "absence" } | { readonly kind: "initializer"; readonly instance: BodyInstance } | { readonly kind: "empty-rest" }, Root>(cursor, fields, "value", (<NextRoot>(next: Cursor, done: (value: { readonly kind: "absence" } | { readonly kind: "initializer"; readonly instance: BodyInstance } | { readonly kind: "empty-rest" }) => TextStep<NextRoot>) => atomicText(next, cursor => choice(cursor, ["absence","initializer","empty-rest"]), label => atomicText(next, cursor => delimiter(cursor, "("), () => { const fields: RecordFields = { given: new Set<string>() }; switch(label) {
case "absence":
case "empty-rest":
return atomicText(next, next => closeRecord(next, fields), () =>
      acceptText({ kind: label }, done));
case "initializer":
return fieldText<BodyInstance, NextRoot>(next, fields, "instance", (next, done) => atomicText(next, readInstance, done), instanceValue =>
    atomicText(next, next => closeRecord(next, fields), () =>
        acceptText({ kind: label, instance: instanceValue }, done)));
} }))), valueValue =>
      atomicText(cursor, next => closeRecord(next, fields), () =>
          acceptText({ kind: label, parameter: parameterValue, value: valueValue }, finish))));
        case "rest":
          return fieldText<number, Root>(cursor, fields, "parameter", (next, done) => atomicText(next, readNumber, done), parameterValue =>
    fieldText<readonly (TirRestPart)[], Root>(cursor, fields, "parts", (next, done) => arrayText(next, readTirRestPartText, done), partsValue =>
      atomicText(cursor, next => closeRecord(next, fields), () =>
          acceptText({ kind: label, parameter: parameterValue, parts: partsValue }, finish))));
      }
    }));
}

export function readTirProtocolStepText<Root>(cursor: Cursor, finish: (value: TirProtocolStep) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "TirProtocolStep"), fields =>
    fieldText<"acquire" | "next" | "done" | "value" | "finish" | "fail" | "await" | "dispose" | "completion", Root>(cursor, fields, "role", (next, done) => atomicText(next, cursor => readStringChoice(cursor, ["acquire","next","done","value","finish","fail","await","dispose","completion"]), done), roleValue =>
    fieldText<TypedOperation, Root>(cursor, fields, "operation", readTypedOperationText, operationValue =>
      fieldText<ResolvedCallee | null, Root>(cursor, fields, "callee", (next, done) => nullableText(next, readResolvedCalleeText, done), calleeValue =>
        atomicText(cursor, next => closeRecord(next, fields), () =>
            acceptText({ role: roleValue, operation: operationValue, callee: calleeValue }, finish))))));
}

export function readTirRestPartText<Root>(cursor: Cursor, finish: (value: TirRestPart) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => choice(next, ["value","spread"]), label =>
    atomicText(cursor, next => delimiter(next, "("), () => {
      const fields: RecordFields = { given: new Set<string>() };
      switch (label) {
        case "value":
          return fieldText<NodeId, Root>(cursor, fields, "expression", (next, done) => atomicText(next, readNodeId, done), expressionValue =>
    atomicText(cursor, next => closeRecord(next, fields), () =>
        acceptText({ kind: label, expression: expressionValue }, finish)));
        case "spread":
          return fieldText<NodeId, Root>(cursor, fields, "expression", (next, done) => atomicText(next, readNodeId, done), expressionValue =>
    fieldText<readonly (TyId)[] | null, Root>(cursor, fields, "tuple", (next, done) => nullableText(next, (next, done) => arrayText(next, (next, done) => atomicText(next, readTypeId, done), done), done), tupleValue =>
      atomicText(cursor, next => closeRecord(next, fields), () =>
          acceptText({ kind: label, expression: expressionValue, tuple: tupleValue }, finish))));
      }
    }));
}

export function readTypedValueText<Root>(cursor: Cursor, finish: (value: TypedValue) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "TypedValue"), fields => readTypedValueFields(cursor, fields, finish));
}

export function readTypedValueFields<Root>(cursor: Cursor, fields: RecordFields, finish: (value: TypedValue) => TextStep<Root>): TextStep<Root> {
  return readTypedValuePayload(cursor, fields, value => atomicText(cursor, next => closeRecord(next, fields), () => acceptText(value, finish)));
}

export function readTypedValuePayload<Root>(cursor: Cursor, fields: RecordFields, finish: (value: TypedValue) => TextStep<Root>): TextStep<Root> {
  return fieldText<TyId, Root>(cursor, fields, "type", (next, done) => atomicText(next, readTypeId, done), typeValue =>
    fieldText<TyId, Root>(cursor, fields, "convertedType", (next, done) => atomicText(next, readTypeId, done), convertedTypeValue =>
      fieldText<ConversionDecision, Root>(cursor, fields, "conversion", readConversionDecisionText, conversionValue =>
        fieldText<RefinementDecision | null, Root>(cursor, fields, "narrowing", (next, done) => nullableText(next, readRefinementDecisionText, done), narrowingValue =>
          fieldText<number | null, Root>(cursor, fields, "evidenceIndex", (next, done) => nullableText(next, (next, done) => atomicText(next, readNumber, done), done), evidenceIndexValue =>
            fieldText<TirDemand, Root>(cursor, fields, "demand", readTirDemandText, demandValue =>
              acceptText({ type: typeValue, convertedType: convertedTypeValue, conversion: conversionValue, narrowing: narrowingValue,
                evidenceIndex: evidenceIndexValue, demand: demandValue }, finish)))))));
}

export function readTirLocalText<Root>(cursor: Cursor, finish: (value: TirLocal) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "TirLocal"), fields =>
    fieldText<LocalId, Root>(cursor, fields, "id", (next, done) => atomicText(next, readLocalId, done), idValue =>
    fieldText<SourceNodeRef, Root>(cursor, fields, "declaration", (next, done) => atomicText(next, readSourceNodeRef, done), declarationValue =>
      fieldText<string, Root>(cursor, fields, "name", (next, done) => atomicText(next, readString, done), nameValue =>
        fieldText<TirLocal["role"], Root>(cursor, fields, "role", (next, done) => atomicText(next, cursor => readStringChoice(cursor, ["parameter","binding","capture","catch","iteration"]), done), roleValue =>
          fieldText<LocalRef | null, Root>(cursor, fields, "capturedFrom", (next, done) => nullableText(next, (next, done) => atomicText(next, readLocalRef, done), done), capturedFromValue =>
            fieldText<boolean, Root>(cursor, fields, "mutable", (next, done) => atomicText(next, readBoolean, done), mutableValue =>
              fieldText<TyId, Root>(cursor, fields, "storage", (next, done) => atomicText(next, readTypeId, done), storageValue =>
                atomicText(cursor, next => closeRecord(next, fields), () =>
                    acceptText({ id: idValue, declaration: declarationValue, name: nameValue, role: roleValue, capturedFrom: capturedFromValue, mutable: mutableValue, storage: storageValue }, finish))))))))));
}

export function readClassReceiverText<Root>(cursor: Cursor, finish: (value: TirClassReceiver) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => openRecord(next, "TirClassReceiver"), fields =>
    fieldText<ItemNodeRef, Root>(cursor, fields, "declaration", (next, done) => atomicText(next, readItemNodeRef, done), declaration =>
    fieldText<TyId, Root>(cursor, fields, "storage", (next, done) => atomicText(next, readTypeId, done), storage =>
    atomicText(cursor, next => closeRecord(next, fields), () => acceptText({ declaration, storage }, finish)))));
}

export function readTirBodyText<Root>(cursor: Cursor, chapter: ChapterReadPorts, finish: (value: SyntaxValue<TirBody>) => TextStep<Root>): TextStep<Root> {
  return atomicText(cursor, next => choice(next, ["TirBody", "TirClassBody"]), label =>
    atomicText(cursor, next => delimiter(next, "("), () => {
      const fields: RecordFields = { given: new Set() };
      const read = (classReceiver: TirClassReceiver | undefined) => readBodyFields(cursor, fields, chapter, classReceiver, finish);
      return label === "TirClassBody" ? fieldText<TirClassReceiver, Root>(cursor, fields, "classReceiver", readClassReceiverText, read)
        : read(undefined);
    }));
}

function readBodyFields<Root>(cursor: Cursor, fields: RecordFields, chapter: ChapterReadPorts, classReceiver: TirClassReceiver | undefined,
  finish: (value: SyntaxValue<TirBody>) => TextStep<Root>): TextStep<Root> {
  return fieldText<BodyId, Root>(cursor, fields, "body", (next, done) => atomicText(next, readBodyId, done), bodyValue =>
    fieldText<DefId, Root>(cursor, fields, "owner", (next, done) => atomicText(next, readDefinitionId, done), ownerValue =>
    fieldText<ArtifactBindings, Root>(cursor, fields, "bindings", (next, done) => atomicText(next, readArtifactBindings, done), bindingsValue =>
    fieldText<BindingVector, Root>(cursor, fields, "lexicalBindings", (next, done) => atomicText(next, readBindings, done), lexicalBindingsValue =>
    fieldText<"parametric" | "binding-dependent", Root>(cursor, fields, "dependence", (next, done) => atomicText(next, cursor => readStringChoice(cursor, ["parametric","binding-dependent"]), done), dependenceValue =>
    fieldText<SigId, Root>(cursor, fields, "signature", (next, done) => atomicText(next, readSignatureId, done), signatureValue =>
    fieldText<TyId, Root>(cursor, fields, "completion", (next, done) => atomicText(next, readTypeId, done), completionValue =>
    fieldText<TyId | null, Root>(cursor, fields, "yielded", (next, done) => nullableText(next, (next, done) => atomicText(next, readTypeId, done), done), yieldedValue =>
    fieldText<TyId | null, Root>(cursor, fields, "sent", (next, done) => nullableText(next, (next, done) => atomicText(next, readTypeId, done), done), sentValue =>
    fieldText<readonly SyntaxValue<TirFormal>[], Root>(cursor, fields, "params", (next, done) => arrayText(next, (current, accept) => readSyntaxReference(current, chapter.formal, accept), done), paramsValue =>
    fieldText<readonly (TirLocal)[], Root>(cursor, fields, "locals", (next, done) => arrayText(next, readTirLocalText, done), localsValue =>
    fieldText<SyntaxValue<TirBodyRoot>, Root>(cursor, fields, "root", (next, done) => readSyntaxReference(next, chapter.bodyRoot, done), rootValue =>
    fieldText<readonly (BodyId)[], Root>(cursor, fields, "nestedBodies", (next, done) => arrayText(next, (next, done) => atomicText(next, readBodyId, done), done), nestedBodiesValue =>
    fieldText<readonly (BodyCaptureRow)[], Root>(cursor, fields, "captures", (next, done) => arrayText(next, readBodyCaptureRowText, done), capturesValue =>
    fieldText<readonly (HirLexicalScope)[], Root>(cursor, fields, "scopes", (next, done) => arrayText(next, readHirLexicalScopeText, done), scopesValue =>
    fieldText<readonly (TypeEvidence)[], Root>(cursor, fields, "evidence", (next, done) => arrayText(next, readTypeEvidenceText, done), evidenceValue =>
    fieldText<boolean, Root>(cursor, fields, "asynchronous", (next, done) => atomicText(next, readBoolean, done), asynchronousValue =>
    fieldText<boolean, Root>(cursor, fields, "generator", (next, done) => atomicText(next, readBoolean, done), generatorValue =>
    fieldText<boolean | null, Root>(cursor, fields, "reachesEnd", (next, done) => nullableText(next, (current, accept) => atomicText(current, readBoolean, accept), done), reachesEnd =>
    finishSyntaxRecord<TirBody, Root>(cursor, fields, {
      resolve: () => resolveSyntaxValue(rootValue, root => ({ body: bodyValue, owner: ownerValue, bindings: bindingsValue, lexicalBindings: lexicalBindingsValue, dependence: dependenceValue, signature: signatureValue, completion: completionValue, yielded: yieldedValue, sent: sentValue, ...(classReceiver === undefined ? {} : { classReceiver }), params: paramsValue.map(parameter => parameter.resolve()), locals: localsValue, root: root, nestedBodies: nestedBodiesValue, captures: capturesValue, scopes: scopesValue, evidence: evidenceValue, asynchronous: asynchronousValue, generator: generatorValue, reachesEnd })),
    }, finish))))))))))))))))))));
}
