import { unionRecord } from "./visit-layouts.js";
import type { TirRecordVisitPlan } from "./visit-layouts.js";
import type {
  BindingVector, MemberKey, MemberOrigin, ReferenceArgumentField, TypeComponent, TypeEvidence
} from "../ir-types/contract.js";
import type {
  ItemNodeRef, LocalRef, NodeRef
} from "../ids/contract.js";
import type {
  HirCallableEndpoint
} from "../ir-hir/contract.js";
import type {
  AccessLocation, ApplicationDecision, BodyCaptureRow, CaptureRow, CheckRequirement, ClosureDecision, CompletionEndpoint, ConstructionPartDecision, OperationExecution, CorrespondenceStep, EmbeddingDecision, EmbeddingProof, LiteralConstructionPart, MemberDecision, OperationDecision, OperationIdentity, ParameterMapping, ProtocolStepDecision, ProtocolStepOperation, RefinementDecision
} from "../ir-infer/contract.js";
import type { BackedConversionIdentity, ConversionIdentity } from "./contract.js";
import type { ApplicationSelection, NativeArrayConstructionOperation, NativeArrayPlan } from "../ir-infer/contract.js";
import type { TirVisitKernel, TirTypedRecordWork } from "./visit-layouts.js";
import { scalarWork, referenceWork, nullableWork, sequenceWork, withBindingOwner } from "./visit-layouts.js";

export interface RuleDecisionsTextReads {
  readonly work_BindingVector: TirRecordVisitPlan<BindingVector>;
  readonly work_LocalRef: TirRecordVisitPlan<LocalRef>;
  readonly work_CorrespondenceStep: TirRecordVisitPlan<CorrespondenceStep>;
  readonly work_HirCallableEndpoint: TirRecordVisitPlan<HirCallableEndpoint>;
  readonly work_MemberKey: TirRecordVisitPlan<MemberKey>;
  readonly work_MemberOrigin: TirRecordVisitPlan<MemberOrigin>;
  readonly work_NodeRef: TirRecordVisitPlan<NodeRef>;
  readonly work_ItemNodeRef: TirRecordVisitPlan<ItemNodeRef>;
  readonly work_OperationIdentity: TirRecordVisitPlan<OperationIdentity>;
  readonly exactArray: TirRecordVisitPlan<NativeArrayConstructionOperation>;
  readonly work_OperationIdentity_conversion: TirRecordVisitPlan<ConversionIdentity>;
  readonly work_OperationIdentity_library: TirRecordVisitPlan<BackedConversionIdentity>;
  readonly work_OperationIdentity_core: TirRecordVisitPlan<BackedConversionIdentity>;
  readonly work_TypeComponent: TirRecordVisitPlan<TypeComponent>;
  readonly work_TypeEvidence: TirRecordVisitPlan<TypeEvidence>;
}

export interface RuleDecisionsTextModel {
  readonly work_OperationDecision_conversion: TirRecordVisitPlan<OperationDecision & { readonly operation: ConversionIdentity }>;
  readonly work_OperationDecision_backed: TirRecordVisitPlan<OperationDecision & { readonly operation: BackedConversionIdentity }>;
  readonly work_ClosureDecision: TirRecordVisitPlan<ClosureDecision>;
  readonly work_CaptureRow: TirRecordVisitPlan<CaptureRow>;
  readonly work_BodyCaptureRow: TirRecordVisitPlan<BodyCaptureRow>;
  readonly work_OperationDecision: TirRecordVisitPlan<OperationDecision>;
  readonly work_ConstructionPartDecision: TirRecordVisitPlan<ConstructionPartDecision>;
  readonly work_ProtocolStepDecision: TirRecordVisitPlan<ProtocolStepDecision>;
  readonly work_ProtocolStepOperation_call: TirRecordVisitPlan<ProtocolStepOperation & { readonly kind: "call" }>;
  readonly work_ProtocolStepOperation_core: TirRecordVisitPlan<ProtocolStepOperation & { readonly kind: "core" }>;
  readonly work_ProtocolStepOperation_completion: TirRecordVisitPlan<ProtocolStepOperation & { readonly kind: "completion" }>;
  readonly work_EmbeddingDecision_identity: TirRecordVisitPlan<EmbeddingDecision & { readonly kind: "identity" }>;
  readonly work_EmbeddingDecision_conversion: TirRecordVisitPlan<EmbeddingDecision & { readonly kind: "conversion" }>;
  readonly work_EmbeddingDecision_refused: TirRecordVisitPlan<EmbeddingDecision & { readonly kind: "refused" }>;
  readonly work_EmbeddingProof: TirRecordVisitPlan<EmbeddingProof>;
  readonly work_RefinementDecision_identity: TirRecordVisitPlan<RefinementDecision & { readonly kind: "identity" }>;
  readonly work_RefinementDecision_narrowed: TirRecordVisitPlan<RefinementDecision & { readonly kind: "narrowed" }>;
  readonly work_MemberDecision: TirRecordVisitPlan<MemberDecision>;
  readonly work_ApplicationDecision: TirRecordVisitPlan<ApplicationDecision>;
  readonly work_ApplicationSelection: TirRecordVisitPlan<ApplicationSelection>;
  readonly work_ParameterMapping_argument: TirRecordVisitPlan<ParameterMapping & { readonly kind: "argument" }>;
  readonly work_ParameterMapping_default: TirRecordVisitPlan<ParameterMapping & { readonly kind: "default" }>;
  readonly work_ParameterMapping_omitted: TirRecordVisitPlan<ParameterMapping & { readonly kind: "omitted" }>;
  readonly work_ParameterMapping_rest: TirRecordVisitPlan<ParameterMapping & { readonly kind: "rest" }>;
  readonly work_CompletionEndpoint: TirRecordVisitPlan<CompletionEndpoint>;
  readonly work_LiteralConstructionPart_element: TirRecordVisitPlan<LiteralConstructionPart & { readonly kind: "element" }>;
  readonly work_LiteralConstructionPart_property: TirRecordVisitPlan<LiteralConstructionPart & { readonly kind: "property" }>;
  readonly work_LiteralConstructionPart_spread: TirRecordVisitPlan<LiteralConstructionPart & { readonly kind: "spread" }>;
  readonly work_ProtocolStepOperation: TirRecordVisitPlan<ProtocolStepOperation>;
  readonly work_EmbeddingDecision: TirRecordVisitPlan<EmbeddingDecision>;
  readonly work_RefinementDecision: TirRecordVisitPlan<RefinementDecision>;
  readonly work_ParameterMapping: TirRecordVisitPlan<ParameterMapping>;
  readonly work_LiteralConstructionPart: TirRecordVisitPlan<LiteralConstructionPart>;
}

export const createRuleDecisionsVisits = (kernel: TirVisitKernel, read: RuleDecisionsTextReads): RuleDecisionsTextModel => {
  const { defineRecord } = kernel;
  const work_CheckRequirement_none: TirRecordVisitPlan<CheckRequirement & { readonly kind: "none" }> = defineRecord<CheckRequirement & { readonly kind: "none" }>("CheckRequirement", "none", null, null, fields => fields
    .finish());
  const work_CheckRequirement_required: TirRecordVisitPlan<CheckRequirement & { readonly kind: "required" }> = defineRecord<CheckRequirement & { readonly kind: "required" }>("CheckRequirement", "required", null, null, fields => fields
    .field("failure", value => scalarWork("CheckFailure", value.failure))
    .finish());
  const work_CheckRequirement: TirRecordVisitPlan<CheckRequirement> = unionRecord<CheckRequirement>((value: CheckRequirement): TirTypedRecordWork => {
    switch (value.kind) {
      case "none": return work_CheckRequirement_none.write(value);
      case "required": return work_CheckRequirement_required.write(value);
    }
  });
  const work_AccessLocation_data: TirRecordVisitPlan<AccessLocation & { readonly kind: "data" }> = defineRecord<AccessLocation & { readonly kind: "data" }>("AccessLocation", "data", null, null, fields => fields
    .field("check", value => work_CheckRequirement.write(value.check))
    .field("receiver", value => scalarWork("ReceiverAccess", value.receiver))
    .finish());
  const work_AccessLocation_accessor: TirRecordVisitPlan<AccessLocation & { readonly kind: "accessor" }> = defineRecord<AccessLocation & { readonly kind: "accessor" }>("AccessLocation", "accessor", null, null, fields => fields
    .finish());
  const staticLocation = defineRecord<AccessLocation & { readonly kind: "static" }>("AccessLocation", "static", null, null, fields => fields
    .field("field", value => read.work_ItemNodeRef.write(value.field))
    .field("qualifier", value => scalarWork("StaticQualifier", value.qualifier))
    .finish());
  const methodLocation = defineRecord<Extract<AccessLocation, { readonly kind: "method" }>>("AccessLocation", "method", null, null, fields => fields
      .field("call", value => read.work_NodeRef.write(value.call))
      .finish());
  const work_AccessLocation: TirRecordVisitPlan<AccessLocation> = unionRecord<AccessLocation>((value: AccessLocation): TirTypedRecordWork => {
    switch (value.kind) {
      case "data": return work_AccessLocation_data.write(value);
      case "static": return staticLocation.write(value);
      case "method": return methodLocation.write(value);
      case "accessor": return work_AccessLocation_accessor.write(value);
    }
  });
  const work_OperationExecution_pure: TirRecordVisitPlan<OperationExecution & { readonly kind: "pure" }> = defineRecord<OperationExecution & { readonly kind: "pure" }>("OperationExecution", "pure", null, null, fields => fields
    .finish());
  const arrayInitialization = defineRecord<Extract<OperationExecution, { readonly kind: "array-initialization" }>>("OperationExecution", "array-initialization", null, null,
    fields => fields.finish());
  const suspension = defineRecord<Extract<OperationExecution, { readonly kind: "suspension" }>>("OperationExecution", "suspension", null, null,
    fields => fields.finish());
  const work_OperationExecution_invocation: TirRecordVisitPlan<OperationExecution & { readonly kind: "invocation" }> = defineRecord<OperationExecution & { readonly kind: "invocation" }>("OperationExecution", "invocation", null, null, fields => fields
    .field("writesStorage", value => scalarWork("boolean", value.writesStorage))
    .field("failure", value => scalarWork("FailureKind", value.failure))
    .finish());
  const work_OperationExecution: TirRecordVisitPlan<OperationExecution> = unionRecord<OperationExecution>((value: OperationExecution): TirTypedRecordWork => {
    switch (value.kind) {
      case "pure": return work_OperationExecution_pure.write(value);
      case "array-initialization": return arrayInitialization.write(value);
      case "suspension": return suspension.write(value);
      case "invocation": return work_OperationExecution_invocation.write(value);
    }
  });
  function decisionCodec<Identity extends OperationIdentity, Execution extends OperationExecution>(
    identity: TirRecordVisitPlan<Identity>, execution: TirRecordVisitPlan<Execution>,
  ): TirRecordVisitPlan<OperationDecision & { readonly operation: Identity; readonly execution: Execution }> {
    return defineRecord<OperationDecision & { readonly operation: Identity; readonly execution: Execution }>("OperationDecision", "selected", null, null, fields => fields
    .field("operation", value => identity.write(value.operation))
    .field("operands", value => sequenceWork("[t]", value.operands, actual => referenceWork("t", actual)))
    .field("result", value => referenceWork("t", value.result))
    .field("execution", value => execution.write(value.execution))
    .finish());
  }
  const work_OperationDecision = decisionCodec(read.work_OperationIdentity, work_OperationExecution);
  const nativeArrayPlan: TirRecordVisitPlan<NativeArrayPlan> = decisionCodec(read.exactArray, arrayInitialization);
  const work_OperationDecision_conversion: TirRecordVisitPlan<OperationDecision & { readonly operation: ConversionIdentity }> = defineRecord<OperationDecision & { readonly operation: ConversionIdentity }>("OperationDecision", "selected", null, null, fields => fields
    .field("operation", value => read.work_OperationIdentity.write(value.operation))
    .field("operands", value => sequenceWork("[t]", value.operands, actual => referenceWork("t", actual)))
    .field("result", value => referenceWork("t", value.result))
    .field("execution", value => work_OperationExecution.write(value.execution))
    .finish());
  const work_BackedConversionIdentity: TirRecordVisitPlan<BackedConversionIdentity> = unionRecord<BackedConversionIdentity>((value: BackedConversionIdentity): TirTypedRecordWork => read.work_OperationIdentity.write(value));
  const work_OperationDecision_backed: TirRecordVisitPlan<OperationDecision & { readonly operation: BackedConversionIdentity }> = defineRecord<OperationDecision & { readonly operation: BackedConversionIdentity }>("OperationDecision", "selected", null, null, fields => fields
    .field("operation", value => work_BackedConversionIdentity.write(value.operation))
    .field("operands", value => sequenceWork("[t]", value.operands, actual => referenceWork("t", actual)))
    .field("result", value => referenceWork("t", value.result))
    .field("execution", value => work_OperationExecution.write(value.execution))
    .finish());
  const work_ConstructionPartDecision: TirRecordVisitPlan<ConstructionPartDecision> = defineRecord<ConstructionPartDecision>("ConstructionPartDecision", "ConstructionPartDecision", null, value => ({ kind: "construction-part", value }), fields => fields
    .field("part", value => scalarWork("number", value.part))
    .field("source", value => read.work_NodeRef.write(value.source))
    .field("destination", value => read.work_TypeComponent.write(value.destination))
    .field("member", value => nullableWork(value.member, actual => work_MemberDecision.write(actual)))
    .field("embedding", value => work_EmbeddingDecision.write(value.embedding))
    .finish());
  const work_ProtocolStepDecision: TirRecordVisitPlan<ProtocolStepDecision> = defineRecord<ProtocolStepDecision>("ProtocolStepDecision", "ProtocolStepDecision", null, null, fields => fields
    .field("role", value => scalarWork("ProtocolStepRole", value.role))
    .field("operation", value => work_ProtocolStepOperation.write(value.operation))
    .field("operands", value => sequenceWork("[t]", value.operands, actual => referenceWork("t", actual)))
    .field("result", value => referenceWork("t", value.result))
    .finish());
  const work_ProtocolStepOperation_call: TirRecordVisitPlan<ProtocolStepOperation & { readonly kind: "call" }> = defineRecord<ProtocolStepOperation & { readonly kind: "call" }>("ProtocolStepOperation", "call", null, null, fields => fields
    .field("application", value => work_ApplicationDecision.write(value.application))
    .finish());
  const work_ProtocolStepOperation_core: TirRecordVisitPlan<ProtocolStepOperation & { readonly kind: "core" }> = defineRecord<ProtocolStepOperation & { readonly kind: "core" }>("ProtocolStepOperation", "core", null, null, fields => fields
    .field("declaration", value => referenceWork("def", value.declaration))
    .field("bindings", value => withBindingOwner(read.work_BindingVector.write(value.bindings), value.declaration))
    .finish());
  const protocolAwait = defineRecord<Extract<ProtocolStepOperation, { readonly kind: "await" }>>("ProtocolStepOperation", "await", null, null, fields => fields
    .field("route", value => scalarWork("IntrinsicAwaitRoute", value.route))
    .finish());
  const work_ProtocolStepOperation_completion: TirRecordVisitPlan<ProtocolStepOperation & { readonly kind: "completion" }> = defineRecord<ProtocolStepOperation & { readonly kind: "completion" }>("ProtocolStepOperation", "completion", null, null, fields => fields
    .finish());
  const work_EmbeddingDecision_identity: TirRecordVisitPlan<EmbeddingDecision & { readonly kind: "identity" }> = defineRecord<EmbeddingDecision & { readonly kind: "identity" }>("EmbeddingDecision", "identity", null, null, fields => fields
    .finish());
  const work_EmbeddingDecision_conversion: TirRecordVisitPlan<EmbeddingDecision & { readonly kind: "conversion" }> = defineRecord<EmbeddingDecision & { readonly kind: "conversion" }>("EmbeddingDecision", "conversion", null, null, fields => fields
    .field("conversion", value => scalarWork("ConversionKind", value.conversion))
    .field("proof", value => work_EmbeddingProof.write(value.proof))
    .field("check", value => work_CheckRequirement.write(value.check))
    .finish());
  const nativeSum = defineRecord<Extract<EmbeddingDecision, { readonly kind: "native-sum" }>>(
    "EmbeddingDecision", "native-sum", null, null, fields => fields
      .field("proof", value => work_EmbeddingProof.write(value.proof))
      .field("from", value => referenceWork("t", value.injection.from))
      .field("to", value => referenceWork("t", value.injection.to))
      .field("alternative", value => referenceWork("t", value.injection.alternative))
      .field("fit", value => scalarWork("SumPayloadFit", value.injection.fit))
      .finish());
  const work_EmbeddingDecision_refused: TirRecordVisitPlan<EmbeddingDecision & { readonly kind: "refused" }> = defineRecord<EmbeddingDecision & { readonly kind: "refused" }>("EmbeddingDecision", "refused", null, null, fields => fields
    .field("reason", value => scalarWork("EmbeddingRefusal", value.reason))
    .finish());
  const work_EmbeddingProof: TirRecordVisitPlan<EmbeddingProof> = defineRecord<EmbeddingProof>("EmbeddingProof", "EmbeddingProof", null, null, fields => fields
    .field("steps", value => sequenceWork("[CorrespondenceStep]", value.steps, actual => read.work_CorrespondenceStep.write(actual)))
    .field("conclusion", value => scalarWork("number", value.conclusion))
    .finish());
  const work_RefinementDecision_identity: TirRecordVisitPlan<RefinementDecision & { readonly kind: "identity" }> = defineRecord<RefinementDecision & { readonly kind: "identity" }>("RefinementDecision", "identity", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .finish());
  const work_RefinementDecision_narrowed: TirRecordVisitPlan<RefinementDecision & { readonly kind: "narrowed" }> = defineRecord<RefinementDecision & { readonly kind: "narrowed" }>("RefinementDecision", "narrowed", null, null, fields => fields
    .field("source", value => referenceWork("t", value.source))
    .field("result", value => referenceWork("t", value.result))
    .field("proof", value => work_EmbeddingProof.write(value.proof))
    .field("failure", value => scalarWork("CheckFailure", value.failure))
    .finish());
  const classNarrowed = defineRecord<Extract<RefinementDecision, { readonly kind: "class-narrowed" }>>(
    "RefinementDecision", "class-narrowed", null, null, fields => fields
      .field("source", value => referenceWork("t", value.source))
      .field("result", value => referenceWork("t", value.result))
      .field("predicate", value => read.work_NodeRef.write(value.predicate))
      .field("target", value => read.work_ItemNodeRef.write(value.target))
      .field("failure", value => scalarWork("CheckFailure", value.failure))
      .finish());
  const work_MemberDecision: TirRecordVisitPlan<MemberDecision> = defineRecord<MemberDecision>("MemberDecision", "MemberDecision", null, null, fields => fields
    .field("key", value => read.work_MemberKey.write(value.key))
    .field("origins", value => sequenceWork("[MemberOrigin]", value.origins, actual => read.work_MemberOrigin.write(actual)))
    .field("selectedDeclarations", value => sequenceWork("[def]", value.selectedDeclarations, actual => referenceWork("def", actual)))
    .field("primary", value => nullableWork(value.primary, actual => referenceWork("def", actual)))
    .field("read", value => nullableWork(value.read, actual => referenceWork("t", actual)))
    .field("write", value => nullableWork(value.write, actual => referenceWork("t", actual)))
    .field("getter", value => nullableWork(value.getter, actual => read.work_HirCallableEndpoint.write(actual)))
    .field("setter", value => nullableWork(value.setter, actual => read.work_HirCallableEndpoint.write(actual)))
    .field("bindings", value => withBindingOwner(read.work_BindingVector.write(value.bindings), value.primary))
    .field("location", value => work_AccessLocation.write(value.location))
    .finish());
  const work_ApplicationDecision: TirRecordVisitPlan<ApplicationDecision> = defineRecord<ApplicationDecision>("ApplicationDecision", "ApplicationDecision", null, null, fields => fields
    .field("candidate", value => scalarWork("number", value.candidate))
    .field("advertised", value => read.work_HirCallableEndpoint.write(value.advertised))
    .field("api", value => read.work_HirCallableEndpoint.write(value.api))
    .field("bindings", value => withBindingOwner(read.work_BindingVector.write(value.bindings), value.advertised.declaration))
    .field("implementationBindings", value => withBindingOwner(read.work_BindingVector.write(value.implementationBindings), value.api.declaration))
    .field("parameters", value => sequenceWork("[ParameterMapping]", value.parameters, actual => work_ParameterMapping.write(actual)))
    .field("completion", value => work_CompletionEndpoint.write(value.completion))
    .field("result", value => referenceWork("t", value.result))
    .field("activation", value => nullableWork(value.activation, actual => scalarWork("HandleActivation", actual)))
    .finish());
  const work_ApplicationSelection = defineRecord<ApplicationSelection>("ApplicationSelection", "ApplicationSelection", null, null, fields => fields
    .field("candidate", value => scalarWork("number", value.candidate))
    .field("advertised", value => read.work_HirCallableEndpoint.write(value.advertised))
    .field("api", value => read.work_HirCallableEndpoint.write(value.api))
    .field("bindings", value => withBindingOwner(read.work_BindingVector.write(value.bindings), value.advertised.declaration))
    .field("implementationBindings", value => withBindingOwner(read.work_BindingVector.write(value.implementationBindings), value.api.declaration))
    .field("parameters", value => sequenceWork("[ParameterMapping]", value.parameters, actual => work_ParameterMapping.write(actual)))
    .field("completion", value => work_CompletionEndpoint.write(value.completion))
    .field("activation", value => nullableWork(value.activation, actual => scalarWork("HandleActivation", actual)))
    .finish());
  const work_ParameterMapping_argument: TirRecordVisitPlan<ParameterMapping & { readonly kind: "argument" }> = defineRecord<ParameterMapping & { readonly kind: "argument" }>("ParameterMapping", "argument", null, null, fields => fields
    .field("parameter", value => scalarWork("number", value.parameter))
    .field("argument", value => scalarWork("number", value.argument))
    .field("component", value => nullableWork(value.component, actual => scalarWork("number", actual)))
    .field("passing", value => scalarWork("PassingMode", value.passing))
    .finish());
  const convertedArgument = defineRecord<Extract<ParameterMapping, { readonly kind: "converted-argument" }>>(
    "ParameterMapping", "converted-argument", null, null, fields => fields
    .field("parameter", value => scalarWork("number", value.parameter))
    .field("argument", value => scalarWork("number", value.argument))
    .field("component", value => nullableWork(value.component, actual => scalarWork("number", actual)))
    .field("from", value => referenceWork("t", value.conversion.from))
    .field("to", value => referenceWork("t", value.conversion.to))
    .field("fit", value => scalarWork("ArgumentFit", value.conversion.kind))
    .finish());
  const sumArgument = defineRecord<Extract<ParameterMapping, { readonly kind: "sum-argument" }>>(
    "ParameterMapping", "sum-argument", null, null, fields => fields
    .field("parameter", value => scalarWork("number", value.parameter))
    .field("argument", value => scalarWork("number", value.argument))
    .field("component", value => nullableWork(value.component, actual => scalarWork("number", actual)))
    .field("from", value => referenceWork("t", value.injection.from))
    .field("to", value => referenceWork("t", value.injection.to))
    .field("alternative", value => referenceWork("t", value.injection.alternative))
    .field("fit", value => scalarWork("SumPayloadFit", value.injection.fit))
    .finish());
  const referenceField = defineRecord<ReferenceArgumentField>("ReferenceArgumentField", "ReferenceArgumentField", null, null, fields => fields
    .field("parent", value => nullableWork(value.parent, actual => scalarWork("number", actual)))
    .field("caller", value => scalarWork("def", value.caller))
    .field("formal", value => scalarWork("def", value.formal))
    .field("callerType", value => referenceWork("t", value.callerType))
    .field("formalType", value => referenceWork("t", value.formalType))
    .finish());
  const referenceArgument = defineRecord<Extract<ParameterMapping, { readonly kind: "reference-argument" }>>(
    "ParameterMapping", "reference-argument", null, null, fields => fields
    .field("parameter", value => scalarWork("number", value.parameter))
    .field("argument", value => scalarWork("number", value.argument))
    .field("caller", value => referenceWork("t", value.view.caller))
    .field("formal", value => referenceWork("t", value.view.formal))
    .field("fields", value => sequenceWork("[ReferenceArgumentField]", value.view.fields, row => referenceField.write(row)))
    .finish());
  const work_ParameterMapping_default: TirRecordVisitPlan<ParameterMapping & { readonly kind: "default" }> = defineRecord<ParameterMapping & { readonly kind: "default" }>("ParameterMapping", "default", null, null, fields => fields
    .field("parameter", value => scalarWork("number", value.parameter))
    .field("initializer", value => scalarWork("body", value.initializer))
    .finish());
  const work_ParameterMapping_omitted: TirRecordVisitPlan<ParameterMapping & { readonly kind: "omitted" }> = defineRecord<ParameterMapping & { readonly kind: "omitted" }>("ParameterMapping", "omitted", null, null, fields => fields
    .field("parameter", value => scalarWork("number", value.parameter))
    .field("type", value => referenceWork("t", value.type))
    .finish());
  const work_ParameterMapping_rest: TirRecordVisitPlan<ParameterMapping & { readonly kind: "rest" }> = defineRecord<ParameterMapping & { readonly kind: "rest" }>("ParameterMapping", "rest", null, null, fields => fields
    .field("parameter", value => scalarWork("number", value.parameter))
    .field("arguments", value => sequenceWork("[number]", value.arguments, actual => scalarWork("number", actual)))
    .field("passing", value => scalarWork("PassingMode", value.passing))
    .finish());
  const arrayRestMapping = defineRecord<Extract<ParameterMapping, { readonly kind: "array-rest" }>>("ParameterMapping", "array-rest", null, null, fields => fields
    .field("parameter", value => scalarWork("number", value.parameter))
    .field("arguments", value => sequenceWork("[number]", value.arguments, actual => scalarWork("number", actual)))
    .field("passing", value => scalarWork("PassingMode", value.passing))
    .field("plan", value => nativeArrayPlan.write(value.plan))
    .finish());
  const work_CompletionEndpoint: TirRecordVisitPlan<CompletionEndpoint> = defineRecord<CompletionEndpoint>("CompletionEndpoint", "CompletionEndpoint", null, null, fields => fields
    .field("signature", value => referenceWork("sig", value.signature))
    .field("completion", value => referenceWork("t", value.completion))
    .field("yielded", value => nullableWork(value.yielded, actual => referenceWork("t", actual)))
    .field("sent", value => nullableWork(value.sent, actual => referenceWork("t", actual)))
    .finish());
  const work_LiteralConstructionPart_element: TirRecordVisitPlan<LiteralConstructionPart & { readonly kind: "element" }> = defineRecord<LiteralConstructionPart & { readonly kind: "element" }>("LiteralConstructionPart", "element", null, null, fields => fields
    .field("occurrence", value => read.work_NodeRef.write(value.occurrence))
    .field("value", value => read.work_TypeEvidence.write(value.value))
    .finish());
  const work_LiteralConstructionPart_property: TirRecordVisitPlan<LiteralConstructionPart & { readonly kind: "property" }> = defineRecord<LiteralConstructionPart & { readonly kind: "property" }>("LiteralConstructionPart", "property", null, null, fields => fields
    .field("occurrence", value => read.work_NodeRef.write(value.occurrence))
    .field("key", value => read.work_MemberKey.write(value.key))
    .field("value", value => read.work_TypeEvidence.write(value.value))
    .finish());
  const work_LiteralConstructionPart_spread: TirRecordVisitPlan<LiteralConstructionPart & { readonly kind: "spread" }> = defineRecord<LiteralConstructionPart & { readonly kind: "spread" }>("LiteralConstructionPart", "spread", null, null, fields => fields
    .field("occurrence", value => read.work_NodeRef.write(value.occurrence))
    .field("value", value => read.work_TypeEvidence.write(value.value))
    .finish());
  const work_CaptureRow: TirRecordVisitPlan<CaptureRow> = defineRecord<CaptureRow>("CaptureRow", "CaptureRow", null, null, fields => fields
    .field("local", value => read.work_LocalRef.write(value.local))
    .field("capture", value => scalarWork("LogicalCapture", value.capture))
    .finish());
  const work_BodyCaptureRow: TirRecordVisitPlan<BodyCaptureRow> = defineRecord<BodyCaptureRow>("CaptureRow", "CaptureRow", null, null, fields => fields
    .field("local", value => read.work_LocalRef.write(value.local))
    .field("capture", value => nullableWork(value.capture, actual => scalarWork("LogicalCapture", actual)))
    .finish());
  const work_ClosureDecision: TirRecordVisitPlan<ClosureDecision> = defineRecord<ClosureDecision>("ClosureDecision", "ClosureDecision", null, null, fields => fields
    .field("carrier", value => referenceWork("t", value.carrier))
    .field("captures", value => sequenceWork("[CaptureRow]", value.captures, actual => work_CaptureRow.write(actual)))
    .field("execution", value => work_OperationExecution.write(value.execution))
    .finish());
  const work_ProtocolStepOperation: TirRecordVisitPlan<ProtocolStepOperation> = unionRecord<ProtocolStepOperation>((value: ProtocolStepOperation): TirTypedRecordWork => {
    switch (value.kind) {
      case "call": return work_ProtocolStepOperation_call.write(value);
      case "core": return work_ProtocolStepOperation_core.write(value);
      case "await": return protocolAwait.write(value);
      case "completion": return work_ProtocolStepOperation_completion.write(value);
    }
  });
  const work_EmbeddingDecision: TirRecordVisitPlan<EmbeddingDecision> = unionRecord<EmbeddingDecision>((value: EmbeddingDecision): TirTypedRecordWork => {
    switch (value.kind) {
      case "identity": return work_EmbeddingDecision_identity.write(value);
      case "conversion": return work_EmbeddingDecision_conversion.write(value);
      case "native-sum": return nativeSum.write(value);
      case "refused": return work_EmbeddingDecision_refused.write(value);
    }
  });
  const work_RefinementDecision: TirRecordVisitPlan<RefinementDecision> = unionRecord<RefinementDecision>((value: RefinementDecision): TirTypedRecordWork => {
    switch (value.kind) {
      case "identity": return work_RefinementDecision_identity.write(value);
      case "narrowed": return work_RefinementDecision_narrowed.write(value);
      case "class-narrowed": return classNarrowed.write(value);
    }
  });
  const work_ParameterMapping: TirRecordVisitPlan<ParameterMapping> = unionRecord<ParameterMapping>((value: ParameterMapping): TirTypedRecordWork => {
    switch (value.kind) {
      case "argument": return work_ParameterMapping_argument.write(value);
      case "converted-argument": return convertedArgument.write(value);
      case "sum-argument": return sumArgument.write(value);
      case "reference-argument": return referenceArgument.write(value);
      case "default": return work_ParameterMapping_default.write(value);
      case "omitted": return work_ParameterMapping_omitted.write(value);
      case "rest": return work_ParameterMapping_rest.write(value);
      case "array-rest": return arrayRestMapping.write(value);
    }
  });
  const work_LiteralConstructionPart: TirRecordVisitPlan<LiteralConstructionPart> = unionRecord<LiteralConstructionPart>((value: LiteralConstructionPart): TirTypedRecordWork => {
    switch (value.kind) {
      case "element": return work_LiteralConstructionPart_element.write(value);
      case "property": return work_LiteralConstructionPart_property.write(value);
      case "spread": return work_LiteralConstructionPart_spread.write(value);
    }
  });
  return { work_OperationDecision_conversion, work_OperationDecision_backed, work_CaptureRow, work_BodyCaptureRow, work_ClosureDecision, work_OperationDecision, work_ConstructionPartDecision, work_ProtocolStepDecision, work_ProtocolStepOperation_call, work_ProtocolStepOperation_core, work_ProtocolStepOperation_completion, work_EmbeddingDecision_identity, work_EmbeddingDecision_conversion, work_EmbeddingDecision_refused, work_EmbeddingProof, work_RefinementDecision_identity, work_RefinementDecision_narrowed, work_MemberDecision, work_ApplicationDecision, work_ApplicationSelection, work_ParameterMapping_argument, work_ParameterMapping_default, work_ParameterMapping_omitted, work_ParameterMapping_rest, work_CompletionEndpoint, work_LiteralConstructionPart_element, work_LiteralConstructionPart_property, work_LiteralConstructionPart_spread, work_ProtocolStepOperation, work_EmbeddingDecision, work_RefinementDecision, work_ParameterMapping, work_LiteralConstructionPart };
};
