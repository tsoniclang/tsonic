import { unionRecord } from "./visit-layouts.js";
import type { TirRecordVisitPlan, TirRecordFields } from "./visit-layouts.js";
import type { CapturedFact, HirCallableEndpoint } from "../ir-hir/contract.js";
import type { ItemNodeRef } from "../ids/contract.js";
import { iteratorCodecs } from "./visit-iterator.js";
import type { DeclarationNameExpression, TirClassConstruction, TirEnumResolution, TypedCall, TypedCase, TypedClassConstruction, TypedLayoutApplication, TypedValueOccurrence } from "./contract.js";
import type { TypedElement, TypedIndex } from "./contract.js";
import type {
  BackedConversionIdentity, ConversionDecision, ConversionIdentity, MemberSelection, TargetAccess, TirApplication, TirDemand, TirProtocol, TirResolution, TirSelection, TypedApplication, TypedBigInt, TypedBinary, TypedConditional, TypedConstruction, TypedControlTransfer, TypedDecorator, TypedInstantiation, TypedIteration, TypedKeyword, TypedMember, TypedName, TypedNumber, TypedObjectSpread, TypedOmission, TypedOperation, TypedOperationOf, TypedPrefix, TypedProperty, TypedPropertyKey, TypedProtocolValue, TypedShorthand, TypedSpread, TypedString, TypedTemplate, TypedUnary, TypedUpdate, TypedValue
} from "./contract.js";
import type {
  BindingVector, ExactRational, MemberKey
} from "../ir-types/contract.js";
import type {
  NodeRef, SourceNodeRef
} from "../ids/contract.js";
import type {
  DeclarationTarget, ImportTarget
} from "../ir-hir/contract.js";
import type {
  ApplicationDecision, ConstructionPartDecision, IndexDecision, OperationDecision, RefinementDecision, RuleOutcome
} from "../ir-infer/contract.js";
import type { TirVisitKernel, TirTypedRecordWork } from "./visit-layouts.js";
import { scalarWork, referenceWork, nullableWork, sequenceWork } from "./visit-layouts.js";

export interface PhaseValuesTextReads {
  readonly work_UnavailableCapture: TirRecordVisitPlan<Extract<CapturedFact<never>, { readonly kind: "unavailable" }>>;
  readonly work_BindingVector: TirRecordVisitPlan<BindingVector>;
  readonly work_HirCallableEndpoint: TirRecordVisitPlan<HirCallableEndpoint>;
  readonly work_ItemNodeRef: TirRecordVisitPlan<ItemNodeRef>;
  readonly work_ConstructionPartDecision: TirRecordVisitPlan<ConstructionPartDecision>;
  readonly work_ConversionDecision: TirRecordVisitPlan<ConversionDecision>;
  readonly work_DeclarationTarget: TirRecordVisitPlan<DeclarationTarget>;
  readonly work_ExactRational: TirRecordVisitPlan<ExactRational>;
  readonly work_ImportTarget: TirRecordVisitPlan<ImportTarget>;
  readonly work_MemberKey: TirRecordVisitPlan<MemberKey>;
  readonly work_NodeRef: TirRecordVisitPlan<NodeRef>;
  readonly work_SourceNodeRef: TirRecordVisitPlan<SourceNodeRef>;
  readonly work_O_ApplicationDecision_: TirRecordVisitPlan<RuleOutcome<ApplicationDecision>>;
  readonly work_O_MemberSelection_: TirRecordVisitPlan<RuleOutcome<MemberSelection>>;
  readonly work_O_TirApplication_: TirRecordVisitPlan<RuleOutcome<TirApplication>>;
  readonly classConstruction: TirRecordVisitPlan<TirClassConstruction>;
  readonly work_O_TirProtocol_: TirRecordVisitPlan<RuleOutcome<TirProtocol>>;
  readonly work_O_TypedOperation_: TirRecordVisitPlan<RuleOutcome<TypedOperation>>;
  readonly work_OperationDecision: TirRecordVisitPlan<OperationDecision>;
  readonly work_OperationDecision_conversion: TirRecordVisitPlan<OperationDecision & { readonly operation: ConversionIdentity }>;
  readonly work_OperationDecision_backed: TirRecordVisitPlan<OperationDecision & { readonly operation: BackedConversionIdentity }>;
  readonly work_RefinementDecision: TirRecordVisitPlan<RefinementDecision>;
  readonly work_TargetAccess: TirRecordVisitPlan<TargetAccess>;
  readonly work_TirDemand: TirRecordVisitPlan<TirDemand>;
  readonly work_TirResolution: TirRecordVisitPlan<TirResolution>;
  readonly enumResolution: TirRecordVisitPlan<TirEnumResolution>;
  readonly work_TirSelection: TirRecordVisitPlan<TirSelection>;
}

export interface PhaseValuesTextModel {
  readonly work_TypedOperation: TirRecordVisitPlan<TypedOperation>;
  readonly work_TypedOperation_conversion: TirRecordVisitPlan<TypedOperationOf<ConversionIdentity>>;
  readonly work_TypedOperation_backed: TirRecordVisitPlan<TypedOperationOf<BackedConversionIdentity>>;
  readonly work_TypedValue: TirRecordVisitPlan<TypedValue>;
  readonly work_TypedValueOccurrence: TirRecordVisitPlan<TypedValueOccurrence>;
  readonly work_TypedName_value: TirRecordVisitPlan<TypedName & { readonly role: "value" }>;
  readonly work_TypedName_shorthand_value: TirRecordVisitPlan<TypedName & { readonly role: "shorthand-value" }>;
  readonly work_TypedName_assignment_target: TirRecordVisitPlan<TypedName & { readonly role: "assignment-target" }>;
  readonly work_TypedName_binding_name: TirRecordVisitPlan<TypedName & { readonly role: "binding-name" }>;
  readonly work_TypedName_declaration_name: TirRecordVisitPlan<TypedName & { readonly role: "declaration-name" }>;
  readonly work_TypedName_property_name: TirRecordVisitPlan<TypedName & { readonly role: "property-name" }>;
  readonly work_TypedName_type_name: TirRecordVisitPlan<TypedName & { readonly role: "type-name" }>;
  readonly work_TypedName_label: TirRecordVisitPlan<TypedName & { readonly role: "label" }>;
  readonly work_TypedName_private_name: TirRecordVisitPlan<TypedName & { readonly role: "private-name" }>;
  readonly work_TypedPropertyKey_constant: TirRecordVisitPlan<TypedPropertyKey & { readonly kind: "constant" }>;
  readonly work_TypedPropertyKey_computed: TirRecordVisitPlan<TypedPropertyKey & { readonly kind: "computed" }>;
  readonly work_TypedString_value: TirRecordVisitPlan<TypedString & { readonly role: "value" }>;
  readonly work_TypedString_property_name: TirRecordVisitPlan<TypedString & { readonly role: "property-name" }>;
  readonly work_TypedString_declaration_name: TirRecordVisitPlan<TypedString & { readonly role: "declaration-name" }>;
  readonly work_TypedString_type_literal: TirRecordVisitPlan<TypedString & { readonly role: "type-literal" }>;
  readonly work_TypedString_module_specifier: TirRecordVisitPlan<TypedString & { readonly role: "module-specifier" }>;
  readonly work_TypedString_export_name: TirRecordVisitPlan<TypedString & { readonly role: "export-name" }>;
  readonly work_TypedString_attribute_value: TirRecordVisitPlan<TypedString & { readonly role: "attribute-value" }>;
  readonly work_TypedNumber_value: TirRecordVisitPlan<TypedNumber & { readonly role: "value" }>;
  readonly work_TypedNumber_property_name: TirRecordVisitPlan<TypedNumber & { readonly role: "property-name" }>;
  readonly work_TypedNumber_declaration_name: TirRecordVisitPlan<TypedNumber & { readonly role: "declaration-name" }>;
  readonly work_TypedNumber_type_literal: TirRecordVisitPlan<TypedNumber & { readonly role: "type-literal" }>;
  readonly work_TypedBigInt_value: TirRecordVisitPlan<TypedBigInt & { readonly role: "value" }>;
  readonly work_TypedBigInt_property_name: TirRecordVisitPlan<TypedBigInt & { readonly role: "property-name" }>;
  readonly work_TypedBigInt_declaration_name: TirRecordVisitPlan<TypedBigInt & { readonly role: "declaration-name" }>;
  readonly work_TypedBigInt_type_literal: TirRecordVisitPlan<TypedBigInt & { readonly role: "type-literal" }>;
  readonly work_TypedKeyword_value: TirRecordVisitPlan<TypedKeyword & { readonly role: "value" }>;
  readonly work_TypedKeyword_receiver: TirRecordVisitPlan<TypedKeyword & { readonly role: "receiver" }>;
  readonly work_TypedKeyword_super: TirRecordVisitPlan<TypedKeyword & { readonly role: "super" }>;
  readonly work_TypedKeyword_type_literal: TirRecordVisitPlan<TypedKeyword & { readonly role: "type-literal" }>;
  readonly work_TypedBinary_arithmetic: TirRecordVisitPlan<TypedBinary & { readonly role: "arithmetic" }>;
  readonly work_TypedBinary_comparison: TirRecordVisitPlan<TypedBinary & { readonly role: "comparison" }>;
  readonly work_TypedBinary_short_circuit: TirRecordVisitPlan<TypedBinary & { readonly role: "short-circuit" }>;
  readonly work_TypedBinary_assignment: TirRecordVisitPlan<TypedBinary & { readonly role: "assignment" }>;
  readonly work_TypedBinary_sequence: TirRecordVisitPlan<TypedBinary & { readonly role: "sequence" }>;
  readonly work_TypedUnary: TirRecordVisitPlan<TypedUnary>;
  readonly work_TypedPrefix_value: TirRecordVisitPlan<TypedPrefix & { readonly role: "value" }>;
  readonly work_TypedPrefix_update: TirRecordVisitPlan<TypedPrefix & { readonly role: "update" }>;
  readonly work_TypedPrefix_type_literal: TirRecordVisitPlan<TypedPrefix & { readonly role: "type-literal" }>;
  readonly work_TypedUpdate: TirRecordVisitPlan<TypedUpdate>;
  readonly work_TypedConditional: TirRecordVisitPlan<TypedConditional>;
  readonly work_TypedMember_value: TirRecordVisitPlan<TypedMember & { readonly role: "value" }>;
  readonly work_TypedMember_assignment_target: TirRecordVisitPlan<TypedMember & { readonly role: "assignment-target" }>;
  readonly work_TypedApplication: TirRecordVisitPlan<TypedApplication>;
  readonly work_TypedCall: TirRecordVisitPlan<TypedCall>;
  readonly classConstruction: TirRecordVisitPlan<TypedClassConstruction>;
  readonly work_TypedProtocolValue: TirRecordVisitPlan<TypedProtocolValue>;
  readonly work_TypedSpread: TirRecordVisitPlan<TypedSpread>;
  readonly work_TypedObjectSpread: TirRecordVisitPlan<TypedObjectSpread>;
  readonly work_TypedConstruction_value: TirRecordVisitPlan<TypedConstruction & { readonly role: "value" }>;
  readonly work_TypedConstruction_assignment_pattern: TirRecordVisitPlan<TypedConstruction & { readonly role: "assignment-pattern" }>;
  readonly work_TypedTemplate: TirRecordVisitPlan<TypedTemplate>;
  readonly work_TypedInstantiation_value: TirRecordVisitPlan<TypedInstantiation & { readonly role: "value" }>;
  readonly work_TypedInstantiation_heritage: TirRecordVisitPlan<TypedInstantiation & { readonly role: "heritage" }>;
  readonly work_TypedProperty: TirRecordVisitPlan<TypedProperty>;
  readonly work_TypedShorthand: TirRecordVisitPlan<TypedShorthand>;
  readonly work_TypedOmission: TirRecordVisitPlan<TypedOmission>;
  readonly work_TypedIteration: TirRecordVisitPlan<TypedIteration>;
  readonly work_TypedCase: TirRecordVisitPlan<TypedCase>;
  readonly work_TypedControlTransfer: TirRecordVisitPlan<TypedControlTransfer>;
  readonly work_TypedDecorator: TirRecordVisitPlan<TypedDecorator>;
  readonly work_TypedName: TirRecordVisitPlan<TypedName>;
  readonly work_TypedPropertyKey: TirRecordVisitPlan<TypedPropertyKey>;
  readonly work_TypedString: TirRecordVisitPlan<TypedString>;
  readonly work_TypedNumber: TirRecordVisitPlan<TypedNumber>;
  readonly work_TypedBigInt: TirRecordVisitPlan<TypedBigInt>;
  readonly work_TypedKeyword: TirRecordVisitPlan<TypedKeyword>;
  readonly work_TypedBinary: TirRecordVisitPlan<TypedBinary>;
  readonly work_TypedPrefix: TirRecordVisitPlan<TypedPrefix>;
  readonly work_TypedMember: TirRecordVisitPlan<TypedMember>;
  readonly work_TypedElement: TirRecordVisitPlan<TypedElement>;
  readonly work_TypedConstruction: TirRecordVisitPlan<TypedConstruction>;
  readonly work_TypedInstantiation: TirRecordVisitPlan<TypedInstantiation>;
}

export const createPhaseValuesVisits = (kernel: TirVisitKernel, read: PhaseValuesTextReads): PhaseValuesTextModel => {
  const { defineRecord } = kernel;
  const work_TypedOperation: TirRecordVisitPlan<TypedOperation> = defineRecord<TypedOperation>("TypedOperation", "TypedOperation", null, null, fields => fields
    .field("decision", value => read.work_OperationDecision.write(value.decision))
    .field("permissionScope", value => nullableWork(value.permissionScope, actual => referenceWork("n", actual)))
    .finish());
  const work_TypedOperation_conversion: TirRecordVisitPlan<TypedOperationOf<ConversionIdentity>> = defineRecord<TypedOperationOf<ConversionIdentity>>("TypedOperation", "TypedOperation", null, null, fields => fields
    .field("decision", value => read.work_OperationDecision_conversion.write(value.decision))
    .field("permissionScope", value => nullableWork(value.permissionScope, actual => referenceWork("n", actual)))
    .finish());
  const work_TypedOperation_backed: TirRecordVisitPlan<TypedOperationOf<BackedConversionIdentity>> = defineRecord<TypedOperationOf<BackedConversionIdentity>>("TypedOperation", "TypedOperation", null, null, fields => fields
    .field("decision", value => read.work_OperationDecision_backed.write(value.decision))
    .field("permissionScope", value => nullableWork(value.permissionScope, actual => referenceWork("n", actual)))
    .finish());
  const typedValueFields = <Value extends TypedValue>(fields: TirRecordFields<Value>) => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand));
  const work_TypedValue: TirRecordVisitPlan<TypedValue> = defineRecord<TypedValue>("TypedValue", "TypedValue", null, null, fields => typedValueFields(fields)
    .finish());
  const declarationNameExpression = defineRecord<DeclarationNameExpression>("DeclarationNameExpression", "DeclarationNameExpression", null, null, fields => fields
      .field("role", value => scalarWork("'declaration-name-expression", value.role))
      .finish());
  const work_TypedValueOccurrence = unionRecord<TypedValueOccurrence>(value => "role" in value ? declarationNameExpression.write(value) : work_TypedValue.write(value));
  const keyAvailable = defineRecord<Extract<CapturedFact<MemberKey>, { readonly kind: "available" }>>(
    "C<MemberKey>", "available", null, null, fields => fields
      .field("value", value => read.work_MemberKey.write(value.value))
      .finish());
  const keyFact = unionRecord<CapturedFact<MemberKey>>(value => value.kind === "available"
    ? keyAvailable.write(value) : read.work_UnavailableCapture.write(value));
  const keyDeclaration = defineRecord<Extract<TypedPropertyKey, { readonly kind: "declaration" }>>(
    "TypedPropertyKey", "declaration", null, null, fields => fields
      .field("key", value => keyFact.write(value.key))
      .finish());
  const work_TypedName_value: TirRecordVisitPlan<TypedName & { readonly role: "value" }> = defineRecord<TypedName & { readonly role: "value" }>("TypedName", "TypedName", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("role", value => scalarWork("'value", value.role))
    .field("resolution", value => read.work_TirResolution.write(value.resolution))
    .finish());
  const work_TypedName_shorthand_value: TirRecordVisitPlan<TypedName & { readonly role: "shorthand-value" }> = defineRecord<TypedName & { readonly role: "shorthand-value" }>("TypedName", "TypedName", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("role", value => scalarWork("'shorthand-value", value.role))
    .field("key", value => read.work_MemberKey.write(value.key))
    .field("resolution", value => read.work_TirResolution.write(value.resolution))
    .finish());
  const work_TypedName_assignment_target: TirRecordVisitPlan<TypedName & { readonly role: "assignment-target" }> = defineRecord<TypedName & { readonly role: "assignment-target" }>("TypedName", "TypedName", null, null, fields => fields
    .field("role", value => scalarWork("'assignment-target", value.role))
    .field("resolution", value => read.work_TirResolution.write(value.resolution))
    .field("access", value => read.work_TargetAccess.write(value.access))
    .finish());
  const work_TypedName_binding_name: TirRecordVisitPlan<TypedName & { readonly role: "binding-name" }> = defineRecord<TypedName & { readonly role: "binding-name" }>("TypedName", "TypedName", null, null, fields => fields
    .field("role", value => scalarWork("'binding-name", value.role))
    .field("binding", value => read.work_SourceNodeRef.write(value.binding))
    .finish());
  const work_TypedName_declaration_name: TirRecordVisitPlan<TypedName & { readonly role: "declaration-name" }> = defineRecord<TypedName & { readonly role: "declaration-name" }>("TypedName", "TypedName", null, null, fields => fields
    .field("role", value => scalarWork("'declaration-name", value.role))
    .field("declaration", value => read.work_DeclarationTarget.write(value.declaration))
    .field("storage", value => nullableWork(value.storage, actual => referenceWork("t", actual)))
    .finish());
  const enumQualifier = defineRecord<Extract<TypedName, { readonly role: "enum-qualifier" }>>("TypedName",
    "TypedName", null, null, fields => fields
      .field("role", value => scalarWork("'enum-qualifier", value.role))
      .field("nominal", value => referenceWork("def", value.nominal))
      .finish());
  const work_TypedName_property_name: TirRecordVisitPlan<TypedName & { readonly role: "property-name" }> = defineRecord<TypedName & { readonly role: "property-name" }>("TypedName", "TypedName", null, null, fields => fields
    .field("role", value => scalarWork("'property-name", value.role))
    .field("key", value => read.work_MemberKey.write(value.key))
    .finish());
  const work_TypedName_type_name: TirRecordVisitPlan<TypedName & { readonly role: "type-name" }> = defineRecord<TypedName & { readonly role: "type-name" }>("TypedName", "TypedName", null, null, fields => fields
    .field("role", value => scalarWork("'type-name", value.role))
    .field("type", value => referenceWork("t", value.type))
    .field("declarations", value => sequenceWork("[def]", value.declarations, actual => referenceWork("def", actual)))
    .finish());
  const work_TypedName_label: TirRecordVisitPlan<TypedName & { readonly role: "label" }> = defineRecord<TypedName & { readonly role: "label" }>("TypedName", "TypedName", null, null, fields => fields
    .field("role", value => scalarWork("'label", value.role))
    .field("target", value => read.work_NodeRef.write(value.target))
    .finish());
  const work_TypedName_private_name: TirRecordVisitPlan<TypedName & { readonly role: "private-name" }> = defineRecord<TypedName & { readonly role: "private-name" }>("TypedName", "TypedName", null, null, fields => fields
    .field("role", value => scalarWork("'private-name", value.role))
    .field("declaration", value => referenceWork("def", value.declaration))
    .finish());
  const work_TypedPropertyKey_constant: TirRecordVisitPlan<TypedPropertyKey & { readonly kind: "constant" }> = defineRecord<TypedPropertyKey & { readonly kind: "constant" }>("TypedPropertyKey", "constant", null, null, fields => fields
    .field("key", value => read.work_MemberKey.write(value.key))
    .finish());
  const work_TypedPropertyKey_computed: TirRecordVisitPlan<TypedPropertyKey & { readonly kind: "computed" }> = defineRecord<TypedPropertyKey & { readonly kind: "computed" }>("TypedPropertyKey", "computed", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .finish());
  const work_TypedString_value: TirRecordVisitPlan<TypedString & { readonly role: "value" }> = defineRecord<TypedString & { readonly role: "value" }>("TypedString", "TypedString", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("role", value => scalarWork("'value", value.role))
    .field("value", value => scalarWork("string", value.value))
    .finish());
  const work_TypedString_property_name: TirRecordVisitPlan<TypedString & { readonly role: "property-name" }> = defineRecord<TypedString & { readonly role: "property-name" }>("TypedString", "TypedString", null, null, fields => fields
    .field("role", value => scalarWork("'property-name", value.role))
    .field("key", value => read.work_MemberKey.write(value.key))
    .finish());
  const work_TypedString_declaration_name: TirRecordVisitPlan<TypedString & { readonly role: "declaration-name" }> = defineRecord<TypedString & { readonly role: "declaration-name" }>("TypedString", "TypedString", null, null, fields => fields
    .field("role", value => scalarWork("'declaration-name", value.role))
    .field("declaration", value => read.work_DeclarationTarget.write(value.declaration))
    .finish());
  const work_TypedString_type_literal: TirRecordVisitPlan<TypedString & { readonly role: "type-literal" }> = defineRecord<TypedString & { readonly role: "type-literal" }>("TypedString", "TypedString", null, null, fields => fields
    .field("role", value => scalarWork("'type-literal", value.role))
    .field("type", value => referenceWork("t", value.type))
    .finish());
  const work_TypedString_module_specifier: TirRecordVisitPlan<TypedString & { readonly role: "module-specifier" }> = defineRecord<TypedString & { readonly role: "module-specifier" }>("TypedString", "TypedString", null, null, fields => fields
    .field("role", value => scalarWork("'module-specifier", value.role))
    .field("target", value => read.work_ImportTarget.write(value.target))
    .finish());
  const work_TypedString_export_name: TirRecordVisitPlan<TypedString & { readonly role: "export-name" }> = defineRecord<TypedString & { readonly role: "export-name" }>("TypedString", "TypedString", null, null, fields => fields
    .field("role", value => scalarWork("'export-name", value.role))
    .field("binding", value => read.work_SourceNodeRef.write(value.binding))
    .finish());
  const work_TypedString_attribute_value: TirRecordVisitPlan<TypedString & { readonly role: "attribute-value" }> = defineRecord<TypedString & { readonly role: "attribute-value" }>("TypedString", "TypedString", null, null, fields => fields
    .field("role", value => scalarWork("'attribute-value", value.role))
    .field("value", value => scalarWork("string", value.value))
    .finish());
  const work_TypedNumber_value: TirRecordVisitPlan<TypedNumber & { readonly role: "value" }> = defineRecord<TypedNumber & { readonly role: "value" }>("TypedNumber", "TypedNumber", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("role", value => scalarWork("'value", value.role))
    .field("value", value => read.work_ExactRational.write(value.value))
    .finish());
  const work_TypedNumber_property_name: TirRecordVisitPlan<TypedNumber & { readonly role: "property-name" }> = defineRecord<TypedNumber & { readonly role: "property-name" }>("TypedNumber", "TypedNumber", null, null, fields => fields
    .field("role", value => scalarWork("'property-name", value.role))
    .field("key", value => read.work_MemberKey.write(value.key))
    .finish());
  const work_TypedNumber_declaration_name: TirRecordVisitPlan<TypedNumber & { readonly role: "declaration-name" }> = defineRecord<TypedNumber & { readonly role: "declaration-name" }>("TypedNumber", "TypedNumber", null, null, fields => fields
    .field("role", value => scalarWork("'declaration-name", value.role))
    .field("declaration", value => read.work_DeclarationTarget.write(value.declaration))
    .finish());
  const work_TypedNumber_type_literal: TirRecordVisitPlan<TypedNumber & { readonly role: "type-literal" }> = defineRecord<TypedNumber & { readonly role: "type-literal" }>("TypedNumber", "TypedNumber", null, null, fields => fields
    .field("role", value => scalarWork("'type-literal", value.role))
    .field("type", value => referenceWork("t", value.type))
    .finish());
  const work_TypedBigInt_value: TirRecordVisitPlan<TypedBigInt & { readonly role: "value" }> = defineRecord<TypedBigInt & { readonly role: "value" }>("TypedBigInt", "TypedBigInt", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("role", value => scalarWork("'value", value.role))
    .field("value", value => scalarWork("bigint", value.value))
    .finish());
  const work_TypedBigInt_property_name: TirRecordVisitPlan<TypedBigInt & { readonly role: "property-name" }> = defineRecord<TypedBigInt & { readonly role: "property-name" }>("TypedBigInt", "TypedBigInt", null, null, fields => fields
    .field("role", value => scalarWork("'property-name", value.role))
    .field("key", value => read.work_MemberKey.write(value.key))
    .finish());
  const work_TypedBigInt_declaration_name: TirRecordVisitPlan<TypedBigInt & { readonly role: "declaration-name" }> = defineRecord<TypedBigInt & { readonly role: "declaration-name" }>("TypedBigInt", "TypedBigInt", null, null, fields => fields
    .field("role", value => scalarWork("'declaration-name", value.role))
    .field("declaration", value => read.work_DeclarationTarget.write(value.declaration))
    .finish());
  const work_TypedBigInt_type_literal: TirRecordVisitPlan<TypedBigInt & { readonly role: "type-literal" }> = defineRecord<TypedBigInt & { readonly role: "type-literal" }>("TypedBigInt", "TypedBigInt", null, null, fields => fields
    .field("role", value => scalarWork("'type-literal", value.role))
    .field("type", value => referenceWork("t", value.type))
    .finish());
  const work_TypedKeyword_value: TirRecordVisitPlan<TypedKeyword & { readonly role: "value" }> = defineRecord<TypedKeyword & { readonly role: "value" }>("TypedKeyword", "TypedKeyword", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("role", value => scalarWork("'value", value.role))
    .finish());
  const work_TypedKeyword_receiver: TirRecordVisitPlan<TypedKeyword & { readonly role: "receiver" }> = defineRecord<TypedKeyword & { readonly role: "receiver" }>("TypedKeyword", "TypedKeyword", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("role", value => scalarWork("'receiver", value.role))
    .field("owner", value => referenceWork("def", value.owner))
    .finish());
  const work_TypedKeyword_super: TirRecordVisitPlan<TypedKeyword & { readonly role: "super" }> = defineRecord<TypedKeyword & { readonly role: "super" }>("TypedKeyword", "TypedKeyword", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("role", value => scalarWork("'super", value.role))
    .field("owner", value => referenceWork("def", value.owner))
    .field("base", value => referenceWork("t", value.base))
    .finish());
  const work_TypedKeyword_type_literal: TirRecordVisitPlan<TypedKeyword & { readonly role: "type-literal" }> = defineRecord<TypedKeyword & { readonly role: "type-literal" }>("TypedKeyword", "TypedKeyword", null, null, fields => fields
    .field("role", value => scalarWork("'type-literal", value.role))
    .field("type", value => referenceWork("t", value.type))
    .finish());
  const work_TypedBinary_arithmetic: TirRecordVisitPlan<TypedBinary & { readonly role: "arithmetic" }> = defineRecord<TypedBinary & { readonly role: "arithmetic" }>("TypedBinary", "TypedBinary", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("role", value => scalarWork("'arithmetic", value.role))
    .field("operation", value => read.work_O_TypedOperation_.write(value.operation))
    .finish());
  const work_TypedBinary_comparison: TirRecordVisitPlan<TypedBinary & { readonly role: "comparison" }> = defineRecord<TypedBinary & { readonly role: "comparison" }>("TypedBinary", "TypedBinary", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("role", value => scalarWork("'comparison", value.role))
    .field("operation", value => read.work_O_TypedOperation_.write(value.operation))
    .finish());
  const work_TypedBinary_short_circuit: TirRecordVisitPlan<TypedBinary & { readonly role: "short-circuit" }> = defineRecord<TypedBinary & { readonly role: "short-circuit" }>("TypedBinary", "TypedBinary", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("role", value => scalarWork("'short-circuit", value.role))
    .field("selection", value => read.work_TirSelection.write(value.selection))
    .finish());
  const work_TypedBinary_assignment: TirRecordVisitPlan<TypedBinary & { readonly role: "assignment" }> = defineRecord<TypedBinary & { readonly role: "assignment" }>("TypedBinary", "TypedBinary", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("role", value => scalarWork("'assignment", value.role))
    .field("storage", value => referenceWork("t", value.storage))
    .field("calculation", value => nullableWork(value.calculation, actual => read.work_O_TypedOperation_.write(actual)))
    .field("selection", value => nullableWork(value.selection, actual => read.work_TirSelection.write(actual)))
    .finish());
  const work_TypedBinary_sequence: TirRecordVisitPlan<TypedBinary & { readonly role: "sequence" }> = defineRecord<TypedBinary & { readonly role: "sequence" }>("TypedBinary", "TypedBinary", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("role", value => scalarWork("'sequence", value.role))
    .finish());
  const work_TypedUnary: TirRecordVisitPlan<TypedUnary> = defineRecord<TypedUnary>("TypedUnary", "TypedUnary", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("operation", value => read.work_O_TypedOperation_.write(value.operation))
    .finish());
  const work_TypedPrefix_value: TirRecordVisitPlan<TypedPrefix & { readonly role: "value" }> = defineRecord<TypedPrefix & { readonly role: "value" }>("TypedPrefix", "TypedPrefix", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("role", value => scalarWork("'value", value.role))
    .field("operation", value => read.work_O_TypedOperation_.write(value.operation))
    .finish());
  const work_TypedPrefix_update: TirRecordVisitPlan<TypedPrefix & { readonly role: "update" }> = defineRecord<TypedPrefix & { readonly role: "update" }>("TypedPrefix", "TypedPrefix", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("role", value => scalarWork("'update", value.role))
    .field("storage", value => referenceWork("t", value.storage))
    .field("operation", value => read.work_O_TypedOperation_.write(value.operation))
    .finish());
  const work_TypedPrefix_type_literal: TirRecordVisitPlan<TypedPrefix & { readonly role: "type-literal" }> = defineRecord<TypedPrefix & { readonly role: "type-literal" }>("TypedPrefix", "TypedPrefix", null, null, fields => fields
    .field("role", value => scalarWork("'type-literal", value.role))
    .field("type", value => referenceWork("t", value.type))
    .finish());
  const work_TypedUpdate: TirRecordVisitPlan<TypedUpdate> = defineRecord<TypedUpdate>("TypedUpdate", "TypedUpdate", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("storage", value => referenceWork("t", value.storage))
    .field("operation", value => read.work_O_TypedOperation_.write(value.operation))
    .finish());
  const work_TypedConditional: TirRecordVisitPlan<TypedConditional> = defineRecord<TypedConditional>("TypedConditional", "TypedConditional", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("selection", value => read.work_TirSelection.write(value.selection))
    .finish());
  const work_TypedMember_value: TirRecordVisitPlan<TypedMember & { readonly role: "value" }> = defineRecord<TypedMember & { readonly role: "value" }>("TypedMember", "TypedMember", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("role", value => scalarWork("'value", value.role))
    .field("selection", value => read.work_O_MemberSelection_.write(value.selection))
    .finish());
  const enumMember = defineRecord<Extract<TypedMember, { readonly role: "enum-member" }>>("TypedMember",
    "TypedMember", null, null, fields => fields
      .field("type", value => referenceWork("t", value.type))
      .field("convertedType", value => referenceWork("t", value.convertedType))
      .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
      .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
      .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
      .field("demand", value => read.work_TirDemand.write(value.demand))
      .field("role", value => scalarWork("'enum-member", value.role))
      .field("resolution", value => read.enumResolution.write(value.resolution))
      .finish());
  const extentMember = <Role extends "array-extent" | "string-extent">(tag: Role) =>
    defineRecord<TypedValue & { readonly role: Role; readonly operation: RuleOutcome<TypedOperation> }>("TypedMember",
    "TypedMember", null, null, fields => fields
      .field("type", value => referenceWork("t", value.type))
      .field("convertedType", value => referenceWork("t", value.convertedType))
      .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
      .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
      .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
      .field("demand", value => read.work_TirDemand.write(value.demand))
      .field("role", value => scalarWork("'" + tag, value.role))
      .field("operation", value => read.work_O_TypedOperation_.write(value.operation))
      .finish());
  const arrayExtent = extentMember("array-extent");
  const stringExtent = extentMember("string-extent");
  const intrinsicSymbol = defineRecord<Extract<TypedMember, { readonly role: "intrinsic-symbol" }>>("TypedMember",
    "TypedMember", null, null, fields => typedValueFields(fields)
      .field("role", value => scalarWork("'intrinsic-symbol", value.role))
      .finish());
  const work_TypedMember_assignment_target: TirRecordVisitPlan<TypedMember & { readonly role: "assignment-target" }> = defineRecord<TypedMember & { readonly role: "assignment-target" }>("TypedMember", "TypedMember", null, null, fields => fields
    .field("role", value => scalarWork("'assignment-target", value.role))
    .field("selection", value => read.work_O_MemberSelection_.write(value.selection))
    .field("access", value => read.work_TargetAccess.write(value.access))
    .finish());
  const applicationFields = <Value extends TypedApplication | TypedLayoutApplication>(fields: TirRecordFields<Value>) => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("application", value => read.work_O_TirApplication_.write(value.application));
  const work_TypedApplication: TirRecordVisitPlan<TypedApplication> = defineRecord<TypedApplication>("TypedApplication", "TypedApplication", null, null, fields => applicationFields(fields)
    .field("operation", value => nullableWork(value.operation, actual => read.work_O_TypedOperation_.write(actual)))
    .finish());
  const layoutApplication = defineRecord<TypedLayoutApplication>("TypedLayoutApplication", "TypedLayoutApplication", null, null, fields => applicationFields(fields)
      .field("layout", value => scalarWork("LayoutCallRole", value.layout))
      .finish());
  const classConstruction = defineRecord<TypedClassConstruction>("TypedClassConstruction", "TypedClassConstruction", null, null, fields => typedValueFields(fields)
      .field("classConstruction", value => read.classConstruction.write(value.classConstruction))
      .finish());
  const work_TypedCall = unionRecord<TypedCall>(value => "role" in value ? declarationNameExpression.write(value)
      : "classConstruction" in value ? classConstruction.write(value)
      : "layout" in value ? layoutApplication.write(value) : work_TypedApplication.write(value));
  const protocolValue = (label: "TypedProtocolValue" | "TypedSpread") => defineRecord<TypedProtocolValue>(label, label, null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("protocol", value => read.work_O_TirProtocol_.write(value.protocol))
    .finish());
  const work_TypedProtocolValue = protocolValue("TypedProtocolValue");
  const spreadProtocol = protocolValue("TypedSpread");
  const finiteSpread = defineRecord<Extract<TypedSpread, { readonly role: "finite-call-argument" }>>(
    "FiniteCallSpread", "FiniteCallSpread", null, null,
    fields => fields.finish());
  const arraySpread = defineRecord<Extract<TypedSpread, { readonly role: "native-array-range" }>>(
    "NativeArrayRange", "NativeArrayRange", null, null,
    fields => fields.finish());
  const work_TypedSpread = unionRecord<TypedSpread>(value => "role" in value ? value.role === "finite-call-argument" ? finiteSpread.write(value) : arraySpread.write(value) : spreadProtocol.write(value));
  const work_TypedObjectSpread: TirRecordVisitPlan<TypedObjectSpread> = defineRecord<TypedObjectSpread>("TypedObjectSpread", "TypedObjectSpread", null, null, fields => fields
    .field("construction", value => read.work_O_TypedOperation_.write(value.construction))
    .finish());
  const work_TypedConstruction_value: TirRecordVisitPlan<TypedConstruction & { readonly role: "value" }> = defineRecord<TypedConstruction & { readonly role: "value" }>("TypedConstruction", "TypedConstruction", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("role", value => scalarWork("'value", value.role))
    .field("construction", value => read.work_O_TypedOperation_.write(value.construction))
    .finish());
  const work_TypedConstruction_assignment_pattern: TirRecordVisitPlan<TypedConstruction & { readonly role: "assignment-pattern" }> = defineRecord<TypedConstruction & { readonly role: "assignment-pattern" }>("TypedConstruction", "TypedConstruction", null, null, fields => fields
    .field("role", value => scalarWork("'assignment-pattern", value.role))
    .field("storage", value => referenceWork("t", value.storage))
    .field("parts", value => sequenceWork("[ConstructionPartDecision]", value.parts, actual => read.work_ConstructionPartDecision.write(actual)))
    .finish());
  const work_TypedTemplate: TirRecordVisitPlan<TypedTemplate> = defineRecord<TypedTemplate>("TypedTemplate", "TypedTemplate", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("operation", value => read.work_O_TypedOperation_.write(value.operation))
    .finish());
  const work_TypedInstantiation_value: TirRecordVisitPlan<TypedInstantiation & { readonly role: "value" }> = defineRecord<TypedInstantiation & { readonly role: "value" }>("TypedInstantiation", "TypedInstantiation", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("role", value => scalarWork("'value", value.role))
    .field("bindings", value => read.work_BindingVector.write(value.bindings))
    .field("application", value => nullableWork(value.application, actual => read.work_O_ApplicationDecision_.write(actual)))
    .finish());
  const work_TypedInstantiation_heritage: TirRecordVisitPlan<TypedInstantiation & { readonly role: "heritage" }> = defineRecord<TypedInstantiation & { readonly role: "heritage" }>("TypedInstantiation", "TypedInstantiation", null, null, fields => fields
    .field("role", value => scalarWork("'heritage", value.role))
    .field("type", value => referenceWork("t", value.type))
    .field("bindings", value => read.work_BindingVector.write(value.bindings))
    .field("declarations", value => sequenceWork("[def]", value.declarations, actual => referenceWork("def", actual)))
    .finish());
  const work_TypedProperty: TirRecordVisitPlan<TypedProperty> = defineRecord<TypedProperty>("TypedProperty", "TypedProperty", null, null, fields => fields
    .field("key", value => read.work_MemberKey.write(value.key))
    .field("member", value => read.work_O_MemberSelection_.write(value.member))
    .finish());
  const work_TypedShorthand: TirRecordVisitPlan<TypedShorthand> = defineRecord<TypedShorthand>("TypedShorthand", "TypedShorthand", null, null, fields => fields
    .field("key", value => read.work_MemberKey.write(value.key))
    .field("member", value => read.work_O_MemberSelection_.write(value.member))
    .finish());
  const work_TypedOmission: TirRecordVisitPlan<TypedOmission> = defineRecord<TypedOmission>("TypedOmission", "TypedOmission", null, null, fields => fields
    .field("storage", value => referenceWork("t", value.storage))
    .finish());
  const protocolIteration = defineRecord<Extract<TypedIteration, { readonly role: "protocol" }>>(
    "TypedIteration", "TypedIteration", null, null, fields => fields
    .field("role", value => scalarWork("'protocol", value.role))
    .field("protocol", value => read.work_O_TirProtocol_.write(value.protocol))
    .finish());
  const indexedIteration = defineRecord<Extract<TypedIteration, { readonly role: "indexed" }>>(
    "TypedIteration", "TypedIteration", null, null, fields => fields
    .field("role", value => scalarWork("'indexed", value.role))
    .field("index", value => indexDecision.write(value.index))
    .field("advance", value => work_TypedOperation.write(value.advance))
    .field("storage", value => referenceWork("t", value.storage))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .finish());
  const iterator = iteratorCodecs(kernel, read.work_HirCallableEndpoint, read.work_BindingVector, read.work_ItemNodeRef);
  const selectedIteration = defineRecord<Extract<TypedIteration, { readonly role: "iterator" }>>(
    "TypedIteration", "TypedIteration", null, null, fields => fields
    .field("role", value => scalarWork("'iterator", value.role))
    .field("calls", value => iterator.calls.write(value.calls))
    .field("results", value => sequenceWork("[HirIteratorResultArm]", value.results, result => iterator.result.write(result)))
    .field("storage", value => referenceWork("t", value.storage))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .finish());
  const work_TypedIteration = unionRecord<TypedIteration>(value => value.role === "protocol" ? protocolIteration.write(value)
      : value.role === "indexed" ? indexedIteration.write(value) : selectedIteration.write(value));
  const work_TypedCase: TirRecordVisitPlan<TypedCase> = defineRecord<TypedCase>("TypedCase", "TypedCase", null, null, fields => fields
    .field("operation", value => read.work_O_TypedOperation_.write(value.operation))
    .finish());
  const work_TypedControlTransfer: TirRecordVisitPlan<TypedControlTransfer> = defineRecord<TypedControlTransfer>("TypedControlTransfer", "TypedControlTransfer", null, null, fields => fields
    .field("target", value => read.work_NodeRef.write(value.target))
    .finish());
  const work_TypedDecorator: TirRecordVisitPlan<TypedDecorator> = defineRecord<TypedDecorator>("TypedDecorator", "TypedDecorator", null, null, fields => fields
    .field("application", value => read.work_O_TirApplication_.write(value.application))
    .finish());
  const work_TypedName: TirRecordVisitPlan<TypedName> = unionRecord<TypedName>((value: TypedName): TirTypedRecordWork => {
    if (value.role === "declaration-name-expression") return declarationNameExpression.write(value);
    switch (value.role) {
      case "value": return work_TypedName_value.write(value);
      case "shorthand-value": return work_TypedName_shorthand_value.write(value);
      case "assignment-target": return work_TypedName_assignment_target.write(value);
      case "declaration-name": return work_TypedName_declaration_name.write(value);
      case "property-name": return work_TypedName_property_name.write(value);
      case "type-name": return work_TypedName_type_name.write(value);
      case "label": return work_TypedName_label.write(value);
      case "private-name": return work_TypedName_private_name.write(value);
      case "binding-name": return work_TypedName_binding_name.write(value);
      case "enum-qualifier": return enumQualifier.write(value);
    }
  });
  const work_TypedPropertyKey: TirRecordVisitPlan<TypedPropertyKey> = unionRecord<TypedPropertyKey>((value: TypedPropertyKey): TirTypedRecordWork => {
    switch (value.kind) {
      case "declaration": return keyDeclaration.write(value);
      case "constant": return work_TypedPropertyKey_constant.write(value);
      case "computed": return work_TypedPropertyKey_computed.write(value);
    }
  });
  const work_TypedString: TirRecordVisitPlan<TypedString> = unionRecord<TypedString>((value: TypedString): TirTypedRecordWork => {
    if (value.role === "declaration-name-expression") return declarationNameExpression.write(value);
    switch (value.role) {
      case "value": return work_TypedString_value.write(value);
      case "property-name": return work_TypedString_property_name.write(value);
      case "declaration-name": return work_TypedString_declaration_name.write(value);
      case "type-literal": return work_TypedString_type_literal.write(value);
      case "module-specifier": return work_TypedString_module_specifier.write(value);
      case "export-name": return work_TypedString_export_name.write(value);
      case "attribute-value": return work_TypedString_attribute_value.write(value);
    }
  });
  const work_TypedNumber: TirRecordVisitPlan<TypedNumber> = unionRecord<TypedNumber>((value: TypedNumber): TirTypedRecordWork => {
    if (value.role === "declaration-name-expression") return declarationNameExpression.write(value);
    switch (value.role) {
      case "value": return work_TypedNumber_value.write(value);
      case "property-name": return work_TypedNumber_property_name.write(value);
      case "declaration-name": return work_TypedNumber_declaration_name.write(value);
      case "type-literal": return work_TypedNumber_type_literal.write(value);
    }
  });
  const work_TypedBigInt: TirRecordVisitPlan<TypedBigInt> = unionRecord<TypedBigInt>((value: TypedBigInt): TirTypedRecordWork => {
    switch (value.role) {
      case "value": return work_TypedBigInt_value.write(value);
      case "property-name": return work_TypedBigInt_property_name.write(value);
      case "declaration-name": return work_TypedBigInt_declaration_name.write(value);
      case "type-literal": return work_TypedBigInt_type_literal.write(value);
    }
  });
  const work_TypedKeyword: TirRecordVisitPlan<TypedKeyword> = unionRecord<TypedKeyword>((value: TypedKeyword): TirTypedRecordWork => {
    switch (value.role) {
      case "value": return work_TypedKeyword_value.write(value);
      case "receiver": return work_TypedKeyword_receiver.write(value);
      case "super": return work_TypedKeyword_super.write(value);
      case "type-literal": return work_TypedKeyword_type_literal.write(value);
    }
  });
  const work_TypedBinary: TirRecordVisitPlan<TypedBinary> = unionRecord<TypedBinary>((value: TypedBinary): TirTypedRecordWork => {
    switch (value.role) {
      case "arithmetic": return work_TypedBinary_arithmetic.write(value);
      case "comparison": return work_TypedBinary_comparison.write(value);
      case "short-circuit": return work_TypedBinary_short_circuit.write(value);
      case "assignment": return work_TypedBinary_assignment.write(value);
      case "sequence": return work_TypedBinary_sequence.write(value);
    }
  });
  const work_TypedPrefix: TirRecordVisitPlan<TypedPrefix> = unionRecord<TypedPrefix>((value: TypedPrefix): TirTypedRecordWork => {
    switch (value.role) {
      case "value": return work_TypedPrefix_value.write(value);
      case "update": return work_TypedPrefix_update.write(value);
      case "type-literal": return work_TypedPrefix_type_literal.write(value);
    }
  });
  const work_TypedMember: TirRecordVisitPlan<TypedMember> = unionRecord<TypedMember>((value: TypedMember): TirTypedRecordWork => {
    if (value.role === "declaration-name-expression") return declarationNameExpression.write(value);
    switch (value.role) {
      case "value": return work_TypedMember_value.write(value);
      case "enum-member": return enumMember.write(value);
      case "intrinsic-symbol": return intrinsicSymbol.write(value);
      case "array-extent": return arrayExtent.write(value);
      case "string-extent": return stringExtent.write(value);
      case "assignment-target": return work_TypedMember_assignment_target.write(value);
    }
  });
  const indexDecision = defineRecord<IndexDecision>("IndexDecision", "IndexDecision", null, null, fields => fields
    .field("carrier", value => scalarWork("IndexCarrier", value.carrier))
    .field("holding", value => scalarWork("ReceiverAccess", value.holding))
    .field("receiver", value => referenceWork("t", value.receiver))
    .field("key", value => referenceWork("t", value.key))
    .field("read", value => nullableWork(value.read, actual => referenceWork("t", actual)))
    .field("write", value => nullableWork(value.write, actual => referenceWork("t", actual)))
    .field("failure", value => scalarWork("CheckFailure", value.failure))
    .field("writeCheck", value => nullableWork(value.writeCheck, timing => scalarWork("DestinationCheck", timing)))
    .finish());
  const indexValue = defineRecord<Extract<TypedIndex, { readonly role: "value" }>>("TypedIndex", "TypedIndex", null, null, fields => typedValueFields(fields
    .field("role", value => scalarWork("'value", value.role))
    .field("index", value => indexDecision.write(value.index)))
    .finish());
  const indexTarget = defineRecord<Extract<TypedIndex, { readonly role: "assignment-target" }>>("TypedIndex", "TypedIndex", null, null, fields => fields
    .field("role", value => scalarWork("'assignment-target", value.role))
    .field("index", value => indexDecision.write(value.index))
    .field("access", value => read.work_TargetAccess.write(value.access))
    .finish());
  const work_TypedElement = unionRecord<TypedElement>(value =>
    "index" in value ? value.role === "value" ? indexValue.write(value) : indexTarget.write(value) : work_TypedMember.write(value));
  const work_TypedConstruction: TirRecordVisitPlan<TypedConstruction> = unionRecord<TypedConstruction>((value: TypedConstruction): TirTypedRecordWork => {
    switch (value.role) {
      case "value": return work_TypedConstruction_value.write(value);
      case "assignment-pattern": return work_TypedConstruction_assignment_pattern.write(value);
    }
  });
  const work_TypedInstantiation: TirRecordVisitPlan<TypedInstantiation> = unionRecord<TypedInstantiation>((value: TypedInstantiation): TirTypedRecordWork => {
    switch (value.role) {
      case "value": return work_TypedInstantiation_value.write(value);
      case "heritage": return work_TypedInstantiation_heritage.write(value);
    }
  });
  return { classConstruction, work_TypedElement, work_TypedCase, work_TypedOperation_conversion, work_TypedOperation_backed, work_TypedOperation, work_TypedValue, work_TypedValueOccurrence, work_TypedName_value, work_TypedName_shorthand_value, work_TypedName_assignment_target, work_TypedName_binding_name, work_TypedName_declaration_name, work_TypedName_property_name, work_TypedName_type_name, work_TypedName_label, work_TypedName_private_name, work_TypedPropertyKey_constant, work_TypedPropertyKey_computed, work_TypedString_value, work_TypedString_property_name, work_TypedString_declaration_name, work_TypedString_type_literal, work_TypedString_module_specifier, work_TypedString_export_name, work_TypedString_attribute_value, work_TypedNumber_value, work_TypedNumber_property_name, work_TypedNumber_declaration_name, work_TypedNumber_type_literal, work_TypedBigInt_value, work_TypedBigInt_property_name, work_TypedBigInt_declaration_name, work_TypedBigInt_type_literal, work_TypedKeyword_value, work_TypedKeyword_receiver, work_TypedKeyword_super, work_TypedKeyword_type_literal, work_TypedBinary_arithmetic, work_TypedBinary_comparison, work_TypedBinary_short_circuit, work_TypedBinary_assignment, work_TypedBinary_sequence, work_TypedUnary, work_TypedPrefix_value, work_TypedPrefix_update, work_TypedPrefix_type_literal, work_TypedUpdate, work_TypedConditional, work_TypedMember_value, work_TypedMember_assignment_target, work_TypedApplication, work_TypedCall, work_TypedProtocolValue, work_TypedSpread, work_TypedObjectSpread, work_TypedConstruction_value, work_TypedConstruction_assignment_pattern, work_TypedTemplate, work_TypedInstantiation_value, work_TypedInstantiation_heritage, work_TypedProperty, work_TypedShorthand, work_TypedOmission, work_TypedIteration, work_TypedControlTransfer, work_TypedDecorator, work_TypedName, work_TypedPropertyKey, work_TypedString, work_TypedNumber, work_TypedBigInt, work_TypedKeyword, work_TypedBinary, work_TypedPrefix, work_TypedMember, work_TypedConstruction, work_TypedInstantiation };
};
