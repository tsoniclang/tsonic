import { unionRecord } from "./visit-layouts.js";
import type { TirRecordVisitPlan } from "./visit-layouts.js";
import type {
  BindingVector, LiteralValue, MemberKey, MemberOrigin, TypeComponent, TypeEvidence
} from "../ir-types/contract.js";
import type {
  ItemNodeRef, LocalRef, NodeRef, Origin
} from "../ids/contract.js";
import type {
  HirCallableEndpoint, HirCoreCapture
} from "../ir-hir/contract.js";
import type {
  AuthoredCandidateInput, CandidateArgument, CandidateEndpoint, CandidateInput, CaptureSource, ClosureCaptureEvidence, ClosureInput, ConstructionPartDecision, CoreInput, CorrespondenceStep, DeferredDecision, DeferredInvocation, DomainFitInput, EmbedInput, EmbeddingDecision, IndexInput, LibraryInput, LiteralConstructionInput, LiteralConstructionPart, LiteralFitInput, MemberInput, MemoryEquivalentInput, OperationIdentity, OperatorInput, ProtocolInput, ProtocolStepDecision, RefinementInput, RuleContext
} from "../ir-infer/contract.js";
import type {
  Diagnostic
} from "../diag/contract.js";
import type { TirVisitKernel, TirTypedRecordWork } from "./visit-layouts.js";
import type { ApplicationSelection, NativeArrayConstructionOperation, NativeArrayConstructionPart, OverloadResultInput } from "../ir-infer/contract.js";
import { scalarWork, referenceWork, nullableWork, sequenceWork, withBindingOwner } from "./visit-layouts.js";

export interface RuleInputsTextReads {
  readonly work_ApplicationSelection: TirRecordVisitPlan<ApplicationSelection>;
  readonly work_ItemNodeRef: TirRecordVisitPlan<ItemNodeRef>;
  readonly work_BindingVector: TirRecordVisitPlan<BindingVector>;
  readonly work_ConstructionPartDecision: TirRecordVisitPlan<ConstructionPartDecision>;
  readonly work_Diagnostic: TirRecordVisitPlan<Diagnostic>;
  readonly work_EmbeddingDecision: TirRecordVisitPlan<EmbeddingDecision>;
  readonly work_HirCallableEndpoint: TirRecordVisitPlan<HirCallableEndpoint>;
  readonly work_HirCoreCapture: TirRecordVisitPlan<HirCoreCapture>;
  readonly work_LiteralConstructionPart: TirRecordVisitPlan<LiteralConstructionPart>;
  readonly work_LiteralValue: TirRecordVisitPlan<LiteralValue>;
  readonly work_LocalRef: TirRecordVisitPlan<LocalRef>;
  readonly work_MemberKey: TirRecordVisitPlan<MemberKey>;
  readonly work_MemberOrigin: TirRecordVisitPlan<MemberOrigin>;
  readonly work_NodeRef: TirRecordVisitPlan<NodeRef>;
  readonly work_Origin: TirRecordVisitPlan<Origin>;
  readonly work_ProtocolStepDecision: TirRecordVisitPlan<ProtocolStepDecision>;
  readonly work_TypeComponent: TirRecordVisitPlan<TypeComponent>;
  readonly work_TypeEvidence: TirRecordVisitPlan<TypeEvidence>;
}

export interface RuleInputsTextModel {
  readonly work_OperationIdentity_native_operator: TirRecordVisitPlan<OperationIdentity & { readonly kind: "native-operator" }>;
  readonly work_OperationIdentity_bigint_operator: TirRecordVisitPlan<OperationIdentity & { readonly kind: "bigint-operator" }>;
  readonly work_OperationIdentity_string_operator: TirRecordVisitPlan<OperationIdentity & { readonly kind: "string-operator" }>;
  readonly work_OperationIdentity_boolean_operator: TirRecordVisitPlan<OperationIdentity & { readonly kind: "boolean-operator" }>;
  readonly work_OperationIdentity_absence_test: TirRecordVisitPlan<OperationIdentity & { readonly kind: "absence-test" }>;
  readonly work_OperationIdentity_object_construction: TirRecordVisitPlan<OperationIdentity & { readonly kind: "object-construction" | "array-construction" }>;
  readonly work_OperationIdentity_array_construction: TirRecordVisitPlan<OperationIdentity & { readonly kind: "object-construction" | "array-construction" }>;
  readonly work_OperationIdentity_protocol: TirRecordVisitPlan<OperationIdentity & { readonly kind: "protocol" }>;
  readonly work_OperationIdentity_conversion: TirRecordVisitPlan<OperationIdentity & { readonly kind: "conversion" }>;
  readonly work_OperationIdentity_library: TirRecordVisitPlan<OperationIdentity & { readonly kind: "library" | "core" }>;
  readonly work_OperationIdentity_core: TirRecordVisitPlan<OperationIdentity & { readonly kind: "library" | "core" }>;
  readonly work_OperationIdentity_pointer_address: TirRecordVisitPlan<OperationIdentity & { readonly kind: "pointer-address" | "pointer-read" | "pointer-write" | "pointer-offset" }>;
  readonly work_OperationIdentity_pointer_read: TirRecordVisitPlan<OperationIdentity & { readonly kind: "pointer-address" | "pointer-read" | "pointer-write" | "pointer-offset" }>;
  readonly work_OperationIdentity_pointer_write: TirRecordVisitPlan<OperationIdentity & { readonly kind: "pointer-address" | "pointer-read" | "pointer-write" | "pointer-offset" }>;
  readonly work_OperationIdentity_pointer_offset: TirRecordVisitPlan<OperationIdentity & { readonly kind: "pointer-address" | "pointer-read" | "pointer-write" | "pointer-offset" }>;
  readonly work_OperationIdentity_type_query: TirRecordVisitPlan<OperationIdentity & { readonly kind: "type-query" | "discard" }>;
  readonly work_OperationIdentity_discard: TirRecordVisitPlan<OperationIdentity & { readonly kind: "type-query" | "discard" }>;
  readonly work_CorrespondenceStep: TirRecordVisitPlan<CorrespondenceStep>;
  readonly work_DeferredDecision: TirRecordVisitPlan<DeferredDecision>;
  readonly work_DeferredInvocation_rule_embed: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "embed" }>;
  readonly work_DeferredInvocation_rule_domain_fit: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "domain-fit" }>;
  readonly work_DeferredInvocation_rule_memory_equivalent: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "memory-equivalent" }>;
  readonly work_DeferredInvocation_rule_member: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "member" }>;
  readonly work_DeferredInvocation_rule_index: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "index" }>;
  readonly work_DeferredInvocation_rule_construct_literal: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "construct-literal" }>;
  readonly work_DeferredInvocation_rule_candidate: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "candidate" }>;
  readonly work_DeferredInvocation_rule_operator: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "operator" }>;
  readonly work_DeferredInvocation_rule_literal_fit: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "literal-fit" }>;
  readonly work_DeferredInvocation_rule_protocol: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "protocol" }>;
  readonly work_DeferredInvocation_rule_refinement: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "refinement" }>;
  readonly work_DeferredInvocation_rule_library: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "library" }>;
  readonly work_DeferredInvocation_rule_core: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "core" }>;
  readonly work_RuleContext: TirRecordVisitPlan<RuleContext>;
  readonly work_EmbedInput: TirRecordVisitPlan<EmbedInput>;
  readonly work_DomainFitInput: TirRecordVisitPlan<DomainFitInput>;
  readonly work_MemoryEquivalentInput: TirRecordVisitPlan<MemoryEquivalentInput>;
  readonly work_MemberInput: TirRecordVisitPlan<MemberInput>;
  readonly work_IndexInput: TirRecordVisitPlan<IndexInput>;
  readonly work_LiteralConstructionInput: TirRecordVisitPlan<LiteralConstructionInput>;
  readonly work_CandidateInput: TirRecordVisitPlan<CandidateInput>;
  readonly work_CandidateArgument: TirRecordVisitPlan<CandidateArgument>;
  readonly work_CandidateEndpoint: TirRecordVisitPlan<CandidateEndpoint>;
  readonly work_OperatorInput: TirRecordVisitPlan<OperatorInput>;
  readonly work_LiteralFitInput: TirRecordVisitPlan<LiteralFitInput>;
  readonly work_ProtocolInput: TirRecordVisitPlan<ProtocolInput>;
  readonly work_RefinementInput: TirRecordVisitPlan<RefinementInput>;
  readonly work_LibraryInput: TirRecordVisitPlan<LibraryInput>;
  readonly work_CoreInput: TirRecordVisitPlan<CoreInput>;
  readonly work_ClosureInput: TirRecordVisitPlan<ClosureInput>;
  readonly work_ClosureCaptureEvidence: TirRecordVisitPlan<ClosureCaptureEvidence>;
  readonly work_DeferredInvocation_rule_closure: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "closure" }>;
  readonly work_OperationIdentity: TirRecordVisitPlan<OperationIdentity>;
  readonly exactArray: TirRecordVisitPlan<NativeArrayConstructionOperation>;
  readonly work_DeferredInvocation: TirRecordVisitPlan<DeferredInvocation>;
}

export const createRuleInputsVisits = (kernel: TirVisitKernel, read: RuleInputsTextReads): RuleInputsTextModel => {
  const { defineRecord } = kernel;
  const work_OperationIdentity_native_operator: TirRecordVisitPlan<OperationIdentity & { readonly kind: "native-operator" }> = defineRecord<OperationIdentity & { readonly kind: "native-operator" }>("OperationIdentity", "native-operator", null, null, fields => fields
    .field("operator", value => scalarWork("Operator", value.operator))
    .field("carrier", value => scalarWork("NativePrimitive", value.carrier))
    .finish());
  type FloatingArithmetic = Extract<OperationIdentity, { readonly kind: "floating-arithmetic" }>;
  type IntegerComparison = Extract<OperationIdentity, { readonly kind: "mixed-integer-comparison" }>;
  const integerComparison = defineRecord<IntegerComparison>(
    "OperationIdentity", "mixed-integer-comparison", null, null, fields => fields
      .field("operator", value => scalarWork("IntegerOrder", value.operator))
      .field("left", value => scalarWork("NativeIntegerPrimitive", value.left))
      .field("right", value => scalarWork("NativeIntegerPrimitive", value.right))
      .finish());
  const floatingArithmetic = defineRecord<FloatingArithmetic>(
    "OperationIdentity", "floating-arithmetic", null, null, fields => fields
      .field("operator", value => scalarWork("FloatingOperator", value.operator))
      .field("carrier", value => scalarWork("BinaryFloatCarrier", value.carrier))
      .field("widening", value => nullableWork(value.widening, side => scalarWork("FloatingOperand", side)))
      .finish());
  const work_OperationIdentity_bigint_operator: TirRecordVisitPlan<OperationIdentity & { readonly kind: "bigint-operator" }> = defineRecord<OperationIdentity & { readonly kind: "bigint-operator" }>("OperationIdentity", "bigint-operator", null, null, fields => fields
    .field("operator", value => scalarWork("Operator", value.operator))
    .finish());
  const work_OperationIdentity_string_operator: TirRecordVisitPlan<OperationIdentity & { readonly kind: "string-operator" }> = defineRecord<OperationIdentity & { readonly kind: "string-operator" }>("OperationIdentity", "string-operator", null, null, fields => fields
    .field("operator", value => scalarWork("StringOperator", value.operator))
    .finish());
  const work_OperationIdentity_boolean_operator: TirRecordVisitPlan<OperationIdentity & { readonly kind: "boolean-operator" }> = defineRecord<OperationIdentity & { readonly kind: "boolean-operator" }>("OperationIdentity", "boolean-operator", null, null, fields => fields
    .field("operator", value => scalarWork("BooleanOperator", value.operator))
    .finish());
  const work_OperationIdentity_absence_test: TirRecordVisitPlan<OperationIdentity & { readonly kind: "absence-test" }> = defineRecord<OperationIdentity & { readonly kind: "absence-test" }>("OperationIdentity", "absence-test", null, null, fields => fields
    .field("negated", value => scalarWork("boolean", value.negated))
    .finish());
  type ClassTest = Extract<OperationIdentity, { readonly kind: "class-test" }>;
  const classTest = defineRecord<ClassTest>("OperationIdentity", "class-test", null, null, fields => fields
      .field("target", value => read.work_ItemNodeRef.write(value.target))
      .field("qualifier", value => read.work_NodeRef.write(value.qualifier))
      .finish());
  type ArrayExtent = Extract<OperationIdentity, { readonly kind: "array-extent" }>;
  const arrayExtent = defineRecord<ArrayExtent>("OperationIdentity", "array-extent", null, null, fields => fields
      .field("declaration", value => read.work_ItemNodeRef.write(value.declaration))
      .field("holding", value => scalarWork("ReceiverAccess", value.holding))
      .finish());
  const stringExtent = defineRecord<Extract<OperationIdentity, { readonly kind: "string-extent" }>>(
    "OperationIdentity", "string-extent", null, null, fields => fields
      .field("declaration", value => read.work_ItemNodeRef.write(value.declaration))
      .finish());
  const work_OperationIdentity_object_construction: TirRecordVisitPlan<OperationIdentity & { readonly kind: "object-construction" | "array-construction" }> = defineRecord<OperationIdentity & { readonly kind: "object-construction" | "array-construction" }>("OperationIdentity", "object-construction", null, null, fields => fields
    .field("parts", value => sequenceWork("[ConstructionPartDecision]", value.parts, actual => read.work_ConstructionPartDecision.write(actual)))
    .finish());
  const work_OperationIdentity_array_construction: TirRecordVisitPlan<OperationIdentity & { readonly kind: "object-construction" | "array-construction" }> = defineRecord<OperationIdentity & { readonly kind: "object-construction" | "array-construction" }>("OperationIdentity", "array-construction", null, null, fields => fields
    .field("parts", value => sequenceWork("[ConstructionPartDecision]", value.parts, actual => read.work_ConstructionPartDecision.write(actual)))
    .finish());
  const nativeElement = defineRecord<Extract<NativeArrayConstructionPart, { readonly kind: "element" }>>("NativeArrayConstructionPart", "element", null, null,
    fields => fields
      .field("source", value => read.work_NodeRef.write(value.source))
      .field("component", value => nullableWork(value.component, actual => scalarWork("number", actual)))
      .field("embedding", value => read.work_EmbeddingDecision.write(value.embedding))
      .finish());
  const nativeSpread = defineRecord<Extract<NativeArrayConstructionPart, { readonly kind: "spread" }>>("NativeArrayConstructionPart", "spread", null, null,
    fields => fields
      .field("source", value => read.work_NodeRef.write(value.source))
      .finish());
  const nativePart = unionRecord<NativeArrayConstructionPart>(value => value.kind === "element" ? nativeElement.write(value) : nativeSpread.write(value));
  const exactArray = defineRecord<NativeArrayConstructionOperation>("OperationIdentity",
    "exact-array-construction", null, null, fields => fields
      .field("extent", value => scalarWork("NativeIntegerPrimitive", value.extent))
      .field("holding", value => scalarWork("ReceiverAccess", value.holding))
      .field("extentFailure", value => scalarWork("CheckFailure", value.extentFailure))
      .field("allocationFailure", value => scalarWork("CheckFailure", value.allocationFailure))
      .field("parts", value => sequenceWork("[NativeArrayConstructionPart]", value.parts, part => nativePart.write(part)))
      .finish());
  const work_OperationIdentity_protocol: TirRecordVisitPlan<OperationIdentity & { readonly kind: "protocol" }> = defineRecord<OperationIdentity & { readonly kind: "protocol" }>("OperationIdentity", "protocol", null, null, fields => fields
    .field("protocol", value => scalarWork("ProtocolKind", value.protocol))
    .field("asynchronous", value => scalarWork("boolean", value.asynchronous))
    .field("steps", value => sequenceWork("[ProtocolStepDecision]", value.steps, actual => read.work_ProtocolStepDecision.write(actual)))
    .field("value", value => referenceWork("t", value.value))
    .field("completion", value => referenceWork("t", value.completion))
    .field("yielded", value => nullableWork(value.yielded, actual => referenceWork("t", actual)))
    .field("sent", value => nullableWork(value.sent, actual => referenceWork("t", actual)))
    .field("thrown", value => referenceWork("t", value.thrown))
    .finish());
  const work_OperationIdentity_conversion: TirRecordVisitPlan<OperationIdentity & { readonly kind: "conversion" }> = defineRecord<OperationIdentity & { readonly kind: "conversion" }>("OperationIdentity", "conversion", null, null, fields => fields
    .field("from", value => referenceWork("t", value.from))
    .field("to", value => referenceWork("t", value.to))
    .field("embedding", value => read.work_EmbeddingDecision.write(value.embedding))
    .finish());
  const sumInjection = defineRecord<Extract<OperationIdentity, { readonly kind: "native-sum-injection" }>>(
    "OperationIdentity", "native-sum-injection", null, null, fields => fields
      .field("parameter", value => scalarWork("number", value.parameter))
      .field("from", value => referenceWork("t", value.injection.from))
      .field("to", value => referenceWork("t", value.injection.to))
      .field("alternative", value => referenceWork("t", value.injection.alternative))
      .field("fit", value => scalarWork("SumPayloadFit", value.injection.fit))
      .finish());
  const sumProjection = defineRecord<Extract<OperationIdentity, { readonly kind: "native-sum-projection" }>>(
    "OperationIdentity", "native-sum-projection", null, null, fields => fields
      .field("from", value => referenceWork("t", value.from))
      .field("to", value => referenceWork("t", value.to))
      .finish());
  const work_OperationIdentity_library: TirRecordVisitPlan<OperationIdentity & { readonly kind: "library" | "core" }> = defineRecord<OperationIdentity & { readonly kind: "library" | "core" }>("OperationIdentity", "library", null, null, fields => fields
    .field("declaration", value => referenceWork("def", value.declaration))
    .field("bindings", value => withBindingOwner(read.work_BindingVector.write(value.bindings), value.declaration))
    .finish());
  const work_OperationIdentity_core: TirRecordVisitPlan<OperationIdentity & { readonly kind: "library" | "core" }> = defineRecord<OperationIdentity & { readonly kind: "library" | "core" }>("OperationIdentity", "core", null, null, fields => fields
    .field("declaration", value => referenceWork("def", value.declaration))
    .field("bindings", value => withBindingOwner(read.work_BindingVector.write(value.bindings), value.declaration))
    .finish());
  const work_OperationIdentity_pointer_address: TirRecordVisitPlan<OperationIdentity & { readonly kind: "pointer-address" | "pointer-read" | "pointer-write" | "pointer-offset" }> = defineRecord<OperationIdentity & { readonly kind: "pointer-address" | "pointer-read" | "pointer-write" | "pointer-offset" }>("OperationIdentity", "pointer-address", null, null, fields => fields
    .finish());
  const work_OperationIdentity_pointer_read: TirRecordVisitPlan<OperationIdentity & { readonly kind: "pointer-address" | "pointer-read" | "pointer-write" | "pointer-offset" }> = defineRecord<OperationIdentity & { readonly kind: "pointer-address" | "pointer-read" | "pointer-write" | "pointer-offset" }>("OperationIdentity", "pointer-read", null, null, fields => fields
    .finish());
  const work_OperationIdentity_pointer_write: TirRecordVisitPlan<OperationIdentity & { readonly kind: "pointer-address" | "pointer-read" | "pointer-write" | "pointer-offset" }> = defineRecord<OperationIdentity & { readonly kind: "pointer-address" | "pointer-read" | "pointer-write" | "pointer-offset" }>("OperationIdentity", "pointer-write", null, null, fields => fields
    .finish());
  const work_OperationIdentity_pointer_offset: TirRecordVisitPlan<OperationIdentity & { readonly kind: "pointer-address" | "pointer-read" | "pointer-write" | "pointer-offset" }> = defineRecord<OperationIdentity & { readonly kind: "pointer-address" | "pointer-read" | "pointer-write" | "pointer-offset" }>("OperationIdentity", "pointer-offset", null, null, fields => fields
    .finish());
  const work_OperationIdentity_type_query: TirRecordVisitPlan<OperationIdentity & { readonly kind: "type-query" | "discard" }> = defineRecord<OperationIdentity & { readonly kind: "type-query" | "discard" }>("OperationIdentity", "type-query", null, null, fields => fields
    .finish());
  const work_OperationIdentity_discard: TirRecordVisitPlan<OperationIdentity & { readonly kind: "type-query" | "discard" }> = defineRecord<OperationIdentity & { readonly kind: "type-query" | "discard" }>("OperationIdentity", "discard", null, null, fields => fields
    .finish());
  const work_CorrespondenceStep: TirRecordVisitPlan<CorrespondenceStep> = defineRecord<CorrespondenceStep>("CorrespondenceStep", "CorrespondenceStep", null, null, fields => fields
    .field("from", value => read.work_TypeComponent.write(value.from))
    .field("to", value => read.work_TypeComponent.write(value.to))
    .field("rule", value => scalarWork("CorrespondenceRule", value.rule))
    .field("premises", value => sequenceWork("[number]", value.premises, actual => scalarWork("number", actual)))
    .finish());
  const work_DeferredDecision: TirRecordVisitPlan<DeferredDecision> = defineRecord<DeferredDecision>("DeferredDecision", "DeferredDecision", null, null, fields => fields
    .field("invocation", value => work_DeferredInvocation.write(value.invocation))
    .field("result", value => referenceWork("t", value.result))
    .finish());
  const work_DeferredInvocation_rule_embed: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "embed" }> = defineRecord<DeferredInvocation & { readonly rule: "embed" }>("DeferredInvocation", "DeferredInvocation", null, null, fields => fields
    .field("rule", value => scalarWork("'embed", value.rule))
    .field("input", value => work_EmbedInput.write(value.input))
    .finish());
  const work_DeferredInvocation_rule_domain_fit: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "domain-fit" }> = defineRecord<DeferredInvocation & { readonly rule: "domain-fit" }>("DeferredInvocation", "DeferredInvocation", null, null, fields => fields
    .field("rule", value => scalarWork("'domain-fit", value.rule))
    .field("input", value => work_DomainFitInput.write(value.input))
    .finish());
  const work_DeferredInvocation_rule_memory_equivalent: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "memory-equivalent" }> = defineRecord<DeferredInvocation & { readonly rule: "memory-equivalent" }>("DeferredInvocation", "DeferredInvocation", null, null, fields => fields
    .field("rule", value => scalarWork("'memory-equivalent", value.rule))
    .field("input", value => work_MemoryEquivalentInput.write(value.input))
    .finish());
  const work_DeferredInvocation_rule_member: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "member" }> = defineRecord<DeferredInvocation & { readonly rule: "member" }>("DeferredInvocation", "DeferredInvocation", null, null, fields => fields
    .field("rule", value => scalarWork("'member", value.rule))
    .field("input", value => work_MemberInput.write(value.input))
    .finish());
  const work_DeferredInvocation_rule_index: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "index" }> = defineRecord<DeferredInvocation & { readonly rule: "index" }>("DeferredInvocation", "DeferredInvocation", null, null, fields => fields
    .field("rule", value => scalarWork("'index", value.rule))
    .field("input", value => work_IndexInput.write(value.input))
    .finish());
  const work_DeferredInvocation_rule_construct_literal: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "construct-literal" }> = defineRecord<DeferredInvocation & { readonly rule: "construct-literal" }>("DeferredInvocation", "DeferredInvocation", null, null, fields => fields
    .field("rule", value => scalarWork("'construct-literal", value.rule))
    .field("input", value => work_LiteralConstructionInput.write(value.input))
    .finish());
  const work_DeferredInvocation_rule_candidate: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "candidate" }> = defineRecord<DeferredInvocation & { readonly rule: "candidate" }>("DeferredInvocation", "DeferredInvocation", null, null, fields => fields
    .field("rule", value => scalarWork("'candidate", value.rule))
    .field("input", value => work_CandidateInput.write(value.input))
    .finish());
  const authoredCandidateInvocation = defineRecord<Extract<DeferredInvocation, { readonly rule: "authored-candidate" }>>(
    "DeferredInvocation", "DeferredInvocation", null, null, fields => fields
      .field("rule", value => scalarWork("'authored-candidate", value.rule))
      .field("input", value => authoredCandidateInput.write(value.input))
      .finish());
  const overloadResultInput = defineRecord<OverloadResultInput>("OverloadResultInput", "OverloadResultInput", null, null, fields => fields
    .field("context", value => work_RuleContext.write(value.context))
    .field("selection", value => read.work_ApplicationSelection.write(value.selection))
    .finish());
  const overloadResultInvocation = defineRecord<Extract<DeferredInvocation, { readonly rule: "overload-result" }>>(
    "DeferredInvocation", "DeferredInvocation", null, null, fields => fields
      .field("rule", value => scalarWork("'overload-result", value.rule))
      .field("input", value => overloadResultInput.write(value.input))
      .finish());
  const work_DeferredInvocation_rule_operator: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "operator" }> = defineRecord<DeferredInvocation & { readonly rule: "operator" }>("DeferredInvocation", "DeferredInvocation", null, null, fields => fields
    .field("rule", value => scalarWork("'operator", value.rule))
    .field("input", value => work_OperatorInput.write(value.input))
    .finish());
  const work_DeferredInvocation_rule_literal_fit: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "literal-fit" }> = defineRecord<DeferredInvocation & { readonly rule: "literal-fit" }>("DeferredInvocation", "DeferredInvocation", null, null, fields => fields
    .field("rule", value => scalarWork("'literal-fit", value.rule))
    .field("input", value => work_LiteralFitInput.write(value.input))
    .finish());
  const work_DeferredInvocation_rule_protocol: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "protocol" }> = defineRecord<DeferredInvocation & { readonly rule: "protocol" }>("DeferredInvocation", "DeferredInvocation", null, null, fields => fields
    .field("rule", value => scalarWork("'protocol", value.rule))
    .field("input", value => work_ProtocolInput.write(value.input))
    .finish());
  const work_DeferredInvocation_rule_refinement: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "refinement" }> = defineRecord<DeferredInvocation & { readonly rule: "refinement" }>("DeferredInvocation", "DeferredInvocation", null, null, fields => fields
    .field("rule", value => scalarWork("'refinement", value.rule))
    .field("input", value => work_RefinementInput.write(value.input))
    .finish());
  const work_DeferredInvocation_rule_library: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "library" }> = defineRecord<DeferredInvocation & { readonly rule: "library" }>("DeferredInvocation", "DeferredInvocation", null, null, fields => fields
    .field("rule", value => scalarWork("'library", value.rule))
    .field("input", value => work_LibraryInput.write(value.input))
    .finish());
  const work_DeferredInvocation_rule_core: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "core" }> = defineRecord<DeferredInvocation & { readonly rule: "core" }>("DeferredInvocation", "DeferredInvocation", null, null, fields => fields
    .field("rule", value => scalarWork("'core", value.rule))
    .field("input", value => work_CoreInput.write(value.input))
    .finish());
  const work_RuleContext: TirRecordVisitPlan<RuleContext> = defineRecord<RuleContext>("RuleContext", "RuleContext", null, null, fields => fields
    .field("occurrence", value => read.work_NodeRef.write(value.occurrence))
    .field("origin", value => read.work_Origin.write(value.origin))
    .field("bindings", value => read.work_BindingVector.write(value.bindings))
    .finish());
  const work_EmbedInput: TirRecordVisitPlan<EmbedInput> = defineRecord<EmbedInput>("EmbedInput", "EmbedInput", null, null, fields => fields
    .field("context", value => work_RuleContext.write(value.context))
    .field("from", value => read.work_TypeEvidence.write(value.from))
    .field("to", value => read.work_TypeEvidence.write(value.to))
    .field("role", value => scalarWork("FlowRole", value.role))
    .finish());
  const work_DomainFitInput: TirRecordVisitPlan<DomainFitInput> = defineRecord<DomainFitInput>("DomainFitInput", "DomainFitInput", null, null, fields => fields
    .field("context", value => work_RuleContext.write(value.context))
    .field("value", value => read.work_TypeEvidence.write(value.value))
    .field("domain", value => read.work_TypeEvidence.write(value.domain))
    .finish());
  const work_MemoryEquivalentInput: TirRecordVisitPlan<MemoryEquivalentInput> = defineRecord<MemoryEquivalentInput>("MemoryEquivalentInput", "MemoryEquivalentInput", null, null, fields => fields
    .field("context", value => work_RuleContext.write(value.context))
    .field("left", value => read.work_TypeEvidence.write(value.left))
    .field("right", value => read.work_TypeEvidence.write(value.right))
    .finish());
  const work_MemberInput: TirRecordVisitPlan<MemberInput> = defineRecord<MemberInput>("MemberInput", "MemberInput", null, null, fields => fields
    .field("context", value => work_RuleContext.write(value.context))
    .field("receiver", value => read.work_TypeEvidence.write(value.receiver))
    .field("key", value => read.work_MemberKey.write(value.key))
    .field("access", value => scalarWork("AccessRole", value.access))
    .field("origins", value => sequenceWork("[MemberOrigin]", value.origins, actual => read.work_MemberOrigin.write(actual)))
    .finish());
  const work_IndexInput: TirRecordVisitPlan<IndexInput> = defineRecord<IndexInput>("IndexInput", "IndexInput", null, null, fields => fields
    .field("context", value => work_RuleContext.write(value.context))
    .field("receiver", value => read.work_TypeEvidence.write(value.receiver))
    .field("key", value => read.work_TypeEvidence.write(value.key))
    .field("access", value => scalarWork("AccessRole", value.access))
    .field("result", value => referenceWork("t", value.result))
    .finish());
  const work_LiteralConstructionInput: TirRecordVisitPlan<LiteralConstructionInput> = defineRecord<LiteralConstructionInput>("LiteralConstructionInput", "LiteralConstructionInput", null, null, fields => fields
    .field("context", value => work_RuleContext.write(value.context))
    .field("construction", value => scalarWork("ConstructionKind", value.construction))
    .field("parts", value => sequenceWork("[LiteralConstructionPart]", value.parts, actual => read.work_LiteralConstructionPart.write(actual)))
    .field("destination", value => nullableWork(value.destination, actual => read.work_TypeEvidence.write(actual)))
    .field("result", value => read.work_TypeEvidence.write(value.result))
    .finish());
  const authoredCandidateInput = defineRecord<AuthoredCandidateInput>("AuthoredCandidateInput", "AuthoredCandidateInput", null, null, fields => fields
    .field("context", value => work_RuleContext.write(value.context))
    .field("implementation", value => referenceWork("def", value.implementation))
    .field("callee", value => read.work_TypeEvidence.write(value.callee))
    .field("arguments", value => sequenceWork("[CandidateArgument]", value.arguments, actual => work_CandidateArgument.write(actual)))
    .finish());
  const work_CandidateInput: TirRecordVisitPlan<CandidateInput> = defineRecord<CandidateInput>("CandidateInput", "CandidateInput", null, null, fields => fields
    .field("context", value => work_RuleContext.write(value.context))
    .field("kind", value => scalarWork("ApplicationKind", value.kind))
    .field("callee", value => read.work_TypeEvidence.write(value.callee))
    .field("receiver", value => nullableWork(value.receiver, actual => read.work_TypeEvidence.write(actual)))
    .field("typeArguments", value => sequenceWork("[TypeEvidence]", value.typeArguments, actual => read.work_TypeEvidence.write(actual)))
    .field("arguments", value => sequenceWork("[CandidateArgument]", value.arguments, actual => work_CandidateArgument.write(actual)))
    .field("candidates", value => sequenceWork("[CandidateEndpoint]", value.candidates, actual => work_CandidateEndpoint.write(actual)))
    .finish());
  const work_CandidateArgument: TirRecordVisitPlan<CandidateArgument> = defineRecord<CandidateArgument>("CandidateArgument", "CandidateArgument", null, null, fields => fields
    .field("occurrence", value => read.work_NodeRef.write(value.occurrence))
    .field("kind", value => scalarWork("ArgumentKind", value.kind))
    .field("value", value => read.work_TypeEvidence.write(value.value))
    .field("tuple", value => nullableWork(value.tuple, actual => sequenceWork("[TypeEvidence]", actual, actual => read.work_TypeEvidence.write(actual))))
    .finish());
  const work_CandidateEndpoint: TirRecordVisitPlan<CandidateEndpoint> = defineRecord<CandidateEndpoint>("CandidateEndpoint", "CandidateEndpoint", null, null, fields => fields
    .field("ordinal", value => scalarWork("number", value.ordinal))
    .field("declaration", value => referenceWork("def", value.declaration))
    .field("advertised", value => read.work_HirCallableEndpoint.write(value.advertised))
    .field("advertisedSignature", value => referenceWork("sig", value.advertisedSignature))
    .field("api", value => read.work_HirCallableEndpoint.write(value.api))
    .field("apiSignature", value => referenceWork("sig", value.apiSignature))
    .field("bindings", value => withBindingOwner(read.work_BindingVector.write(value.bindings), value.advertised.declaration))
    .field("conditionalFailure", value => nullableWork(value.conditionalFailure, actual => read.work_Diagnostic.write(actual)))
    .finish());
  const work_OperatorInput: TirRecordVisitPlan<OperatorInput> = defineRecord<OperatorInput>("OperatorInput", "OperatorInput", null, null, fields => fields
    .field("context", value => work_RuleContext.write(value.context))
    .field("operator", value => scalarWork("Operator", value.operator))
    .field("operands", value => sequenceWork("[TypeEvidence]", value.operands, actual => read.work_TypeEvidence.write(actual)))
    .field("permissionScope", value => nullableWork(value.permissionScope, actual => read.work_NodeRef.write(actual)))
    .finish());
  const work_LiteralFitInput: TirRecordVisitPlan<LiteralFitInput> = defineRecord<LiteralFitInput>("LiteralFitInput", "LiteralFitInput", null, null, fields => fields
    .field("context", value => work_RuleContext.write(value.context))
    .field("literal", value => read.work_LiteralValue.write(value.literal))
    .field("destination", value => read.work_TypeEvidence.write(value.destination))
    .finish());
  const work_ProtocolInput: TirRecordVisitPlan<ProtocolInput> = defineRecord<ProtocolInput>("ProtocolInput", "ProtocolInput", null, null, fields => fields
    .field("context", value => work_RuleContext.write(value.context))
    .field("kind", value => scalarWork("ProtocolKind", value.kind))
    .field("asynchronous", value => scalarWork("boolean", value.asynchronous))
    .field("subject", value => nullableWork(value.subject, actual => read.work_TypeEvidence.write(actual)))
    .field("operands", value => sequenceWork("[TypeEvidence]", value.operands, actual => read.work_TypeEvidence.write(actual)))
    .field("completion", value => nullableWork(value.completion, actual => read.work_TypeEvidence.write(actual)))
    .field("yielded", value => nullableWork(value.yielded, actual => read.work_TypeEvidence.write(actual)))
    .field("sent", value => nullableWork(value.sent, actual => read.work_TypeEvidence.write(actual)))
    .field("thrown", value => read.work_TypeEvidence.write(value.thrown))
    .finish());
  const work_DeferredInvocation_rule_closure: TirRecordVisitPlan<DeferredInvocation & { readonly rule: "closure" }> = defineRecord<DeferredInvocation & { readonly rule: "closure" }>("DeferredInvocation", "DeferredInvocation", null, null, fields => fields
    .field("rule", value => scalarWork("'closure", value.rule))
    .field("input", value => work_ClosureInput.write(value.input))
    .finish());
  const work_CaptureSource_binding: TirRecordVisitPlan<CaptureSource & { readonly kind: "binding" }> = defineRecord<CaptureSource & { readonly kind: "binding" }>("CaptureSource", "binding", null, null, fields => fields
    .finish());
  const work_CaptureSource_parameter: TirRecordVisitPlan<CaptureSource & { readonly kind: "parameter" }> = defineRecord<CaptureSource & { readonly kind: "parameter" }>("CaptureSource", "parameter", null, null, fields => fields
    .field("passing", value => scalarWork("PassingMode", value.passing))
    .finish());
  const work_CaptureSource_capture: TirRecordVisitPlan<CaptureSource & { readonly kind: "capture" }> = defineRecord<CaptureSource & { readonly kind: "capture" }>("CaptureSource", "capture", null, null, fields => fields
    .field("capture", value => scalarWork("LogicalCapture", value.capture))
    .finish());
  const work_CaptureSource: TirRecordVisitPlan<CaptureSource> = unionRecord<CaptureSource>((value: CaptureSource): TirTypedRecordWork => {
    switch (value.kind) {
      case "binding": return work_CaptureSource_binding.write(value);
      case "parameter": return work_CaptureSource_parameter.write(value);
      case "capture": return work_CaptureSource_capture.write(value);
    }
  });
  const work_ClosureCaptureEvidence: TirRecordVisitPlan<ClosureCaptureEvidence> = defineRecord<ClosureCaptureEvidence>("ClosureCaptureEvidence", "ClosureCaptureEvidence", null, null, fields => fields
    .field("local", value => read.work_LocalRef.write(value.local))
    .field("value", value => read.work_TypeEvidence.write(value.value))
    .field("reassignable", value => scalarWork("boolean", value.reassignable))
    .field("incoming", value => work_CaptureSource.write(value.incoming))
    .finish());
  const work_ClosureInput: TirRecordVisitPlan<ClosureInput> = defineRecord<ClosureInput>("ClosureInput", "ClosureInput", null, null, fields => fields
    .field("context", value => work_RuleContext.write(value.context))
    .field("callable", value => read.work_TypeEvidence.write(value.callable))
    .field("captures", value => sequenceWork("[ClosureCaptureEvidence]", value.captures, actual => work_ClosureCaptureEvidence.write(actual)))
    .finish());
  const work_RefinementInput: TirRecordVisitPlan<RefinementInput> = defineRecord<RefinementInput>("RefinementInput", "RefinementInput", null, null, fields => fields
    .field("context", value => work_RuleContext.write(value.context))
    .field("source", value => read.work_TypeEvidence.write(value.source))
    .field("checked", value => read.work_TypeEvidence.write(value.checked))
    .finish());
  const work_LibraryInput: TirRecordVisitPlan<LibraryInput> = defineRecord<LibraryInput>("LibraryInput", "LibraryInput", null, null, fields => fields
    .field("context", value => work_RuleContext.write(value.context))
    .field("declaration", value => referenceWork("def", value.declaration))
    .field("receiver", value => nullableWork(value.receiver, actual => read.work_TypeEvidence.write(actual)))
    .field("arguments", value => sequenceWork("[TypeEvidence]", value.arguments, actual => read.work_TypeEvidence.write(actual)))
    .field("result", value => read.work_TypeEvidence.write(value.result))
    .finish());
  const work_CoreInput: TirRecordVisitPlan<CoreInput> = defineRecord<CoreInput>("CoreInput", "CoreInput", null, null, fields => fields
    .field("context", value => work_RuleContext.write(value.context))
    .field("captured", value => read.work_HirCoreCapture.write(value.captured))
    .field("declaration", value => referenceWork("def", value.declaration))
    .field("operands", value => sequenceWork("[TypeEvidence]", value.operands, actual => read.work_TypeEvidence.write(actual)))
    .field("result", value => read.work_TypeEvidence.write(value.result))
    .field("permissionScope", value => nullableWork(value.permissionScope, actual => read.work_NodeRef.write(actual)))
    .finish());
  const work_OperationIdentity: TirRecordVisitPlan<OperationIdentity> = unionRecord<OperationIdentity>((value: OperationIdentity): TirTypedRecordWork => {
    switch (value.kind) {
      case "native-operator": return work_OperationIdentity_native_operator.write(value);
      case "floating-arithmetic": return floatingArithmetic.write(value);
      case "mixed-integer-comparison": return integerComparison.write(value);
      case "bigint-operator": return work_OperationIdentity_bigint_operator.write(value);
      case "string-operator": return work_OperationIdentity_string_operator.write(value);
      case "boolean-operator": return work_OperationIdentity_boolean_operator.write(value);
      case "absence-test": return work_OperationIdentity_absence_test.write(value);
      case "class-test": return classTest.write(value);
      case "array-extent": return arrayExtent.write(value);
      case "string-extent": return stringExtent.write(value);
      case "object-construction": return work_OperationIdentity_object_construction.write(value);
      case "array-construction": return work_OperationIdentity_array_construction.write(value);
      case "exact-array-construction": return exactArray.write(value);
      case "protocol": return work_OperationIdentity_protocol.write(value);
      case "conversion": return work_OperationIdentity_conversion.write(value);
      case "native-sum-injection": return sumInjection.write(value);
      case "native-sum-projection": return sumProjection.write(value);
      case "library": return work_OperationIdentity_library.write(value);
      case "core": return work_OperationIdentity_core.write(value);
      case "pointer-address": return work_OperationIdentity_pointer_address.write(value);
      case "pointer-read": return work_OperationIdentity_pointer_read.write(value);
      case "pointer-write": return work_OperationIdentity_pointer_write.write(value);
      case "pointer-offset": return work_OperationIdentity_pointer_offset.write(value);
      case "type-query": return work_OperationIdentity_type_query.write(value);
      case "discard": return work_OperationIdentity_discard.write(value);
    }
  });
  const work_DeferredInvocation: TirRecordVisitPlan<DeferredInvocation> = unionRecord<DeferredInvocation>((value: DeferredInvocation): TirTypedRecordWork => {
    switch (value.rule) {
      case "embed": return work_DeferredInvocation_rule_embed.write(value);
      case "domain-fit": return work_DeferredInvocation_rule_domain_fit.write(value);
      case "memory-equivalent": return work_DeferredInvocation_rule_memory_equivalent.write(value);
      case "member": return work_DeferredInvocation_rule_member.write(value);
      case "index": return work_DeferredInvocation_rule_index.write(value);
      case "construct-literal": return work_DeferredInvocation_rule_construct_literal.write(value);
      case "candidate": return work_DeferredInvocation_rule_candidate.write(value);
      case "authored-candidate": return authoredCandidateInvocation.write(value);
      case "overload-result": return overloadResultInvocation.write(value);
      case "operator": return work_DeferredInvocation_rule_operator.write(value);
      case "literal-fit": return work_DeferredInvocation_rule_literal_fit.write(value);
      case "protocol": return work_DeferredInvocation_rule_protocol.write(value);
      case "refinement": return work_DeferredInvocation_rule_refinement.write(value);
      case "library": return work_DeferredInvocation_rule_library.write(value);
      case "core": return work_DeferredInvocation_rule_core.write(value);
      case "closure": return work_DeferredInvocation_rule_closure.write(value);
    }
  });
  return { work_ClosureCaptureEvidence, work_ClosureInput, work_DeferredInvocation_rule_closure, work_OperationIdentity_native_operator, work_OperationIdentity_bigint_operator, work_OperationIdentity_string_operator, work_OperationIdentity_boolean_operator, work_OperationIdentity_absence_test, work_OperationIdentity_object_construction, work_OperationIdentity_array_construction, work_OperationIdentity_protocol, work_OperationIdentity_conversion, work_OperationIdentity_library, work_OperationIdentity_core, work_OperationIdentity_pointer_address, work_OperationIdentity_pointer_read, work_OperationIdentity_pointer_write, work_OperationIdentity_pointer_offset, work_OperationIdentity_type_query, work_OperationIdentity_discard, work_CorrespondenceStep, work_DeferredDecision, work_DeferredInvocation_rule_embed, work_DeferredInvocation_rule_domain_fit, work_DeferredInvocation_rule_memory_equivalent, work_DeferredInvocation_rule_member, work_DeferredInvocation_rule_index, work_DeferredInvocation_rule_construct_literal, work_DeferredInvocation_rule_candidate, work_DeferredInvocation_rule_operator, work_DeferredInvocation_rule_literal_fit, work_DeferredInvocation_rule_protocol, work_DeferredInvocation_rule_refinement, work_DeferredInvocation_rule_library, work_DeferredInvocation_rule_core, work_RuleContext, work_EmbedInput, work_DomainFitInput, work_MemoryEquivalentInput, work_MemberInput, work_IndexInput, work_LiteralConstructionInput, work_CandidateInput, work_CandidateArgument, work_CandidateEndpoint, work_OperatorInput, work_LiteralFitInput, work_ProtocolInput, work_RefinementInput, work_LibraryInput, work_CoreInput, work_OperationIdentity, exactArray, work_DeferredInvocation };
};
