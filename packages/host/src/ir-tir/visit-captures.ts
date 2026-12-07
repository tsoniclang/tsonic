import type { Cause } from "../diag/contract.js";
import { unionRecord } from "./visit-layouts.js";
import type { TirRecordVisitPlan } from "./visit-layouts.js";
import type {
  BindingVector, TypeComponent
} from "../ir-types/contract.js";
import type {
  DefId, NodeRef, SourceNodeRef, TyId
} from "../ids/contract.js";
import type {
  CapturedFact, HirArgumentPassingCapture, HirAttributeCapture, HirCapturedType, HirCoreCapture, HirFieldBindingCapture, HirFieldMarkerCapture, HirMarkerApplication, HirMarkersCapture, HirPointerOperationCapture, HirPointerTypeCapture, HirRecordBindingCapture, HirRecordFieldBindingCapture, HirSafetyCapture, HirSafetySelectionCapture
} from "../ir-hir/contract.js";
import type { TirVisitKernel, TirTypedRecordWork } from "./visit-layouts.js";
import { scalarWork, referenceWork, nullableWork, sequenceWork } from "./visit-layouts.js";

export interface CapturesTextReads {
  readonly work_Cause: TirRecordVisitPlan<Cause>;
  readonly work_BindingVector: TirRecordVisitPlan<BindingVector>;
  readonly work_NodeRef: TirRecordVisitPlan<NodeRef>;
  readonly work_C__HirPointerOperationCapture_: TirRecordVisitPlan<CapturedFact<HirPointerOperationCapture | null>>;
  readonly work_C__HirPointerTypeCapture_: TirRecordVisitPlan<CapturedFact<HirPointerTypeCapture | null>>;
  readonly work_SourceNodeRef: TirRecordVisitPlan<SourceNodeRef>;
  readonly work_TypeComponent: TirRecordVisitPlan<TypeComponent>;
}

export interface CapturesTextModel {
  readonly work_HirCoreCapture: TirRecordVisitPlan<HirCoreCapture>;
  readonly work_HirFieldBindingCapture: TirRecordVisitPlan<HirFieldBindingCapture>;
  readonly work_HirRecordFieldBindingCapture: TirRecordVisitPlan<HirRecordFieldBindingCapture>;
  readonly work_HirRecordBindingCapture: TirRecordVisitPlan<HirRecordBindingCapture>;
  readonly work_C__HirFieldBindingCapture__available: TirRecordVisitPlan<CapturedFact<HirFieldBindingCapture | null> & { readonly kind: "available" }>;
  readonly work_C__HirFieldBindingCapture__unavailable: TirRecordVisitPlan<CapturedFact<HirFieldBindingCapture | null> & { readonly kind: "unavailable" }>;
  readonly work_C__HirFieldBindingCapture_: TirRecordVisitPlan<CapturedFact<HirFieldBindingCapture | null>>;
  readonly work_C__HirRecordBindingCapture__available: TirRecordVisitPlan<CapturedFact<HirRecordBindingCapture | null> & { readonly kind: "available" }>;
  readonly work_C__HirRecordBindingCapture__unavailable: TirRecordVisitPlan<CapturedFact<HirRecordBindingCapture | null> & { readonly kind: "unavailable" }>;
  readonly work_C__HirRecordBindingCapture_: TirRecordVisitPlan<CapturedFact<HirRecordBindingCapture | null>>;
  readonly work_C_BindingVector__available: TirRecordVisitPlan<CapturedFact<BindingVector> & { readonly kind: "available" }>;
  readonly work_C_BindingVector__unavailable: TirRecordVisitPlan<CapturedFact<BindingVector> & { readonly kind: "unavailable" }>;
  readonly work_C_BindingVector_: TirRecordVisitPlan<CapturedFact<BindingVector>>;
  readonly work_C_SourceNodeRef__available: TirRecordVisitPlan<CapturedFact<SourceNodeRef> & { readonly kind: "available" }>;
  readonly work_C_SourceNodeRef__unavailable: TirRecordVisitPlan<CapturedFact<SourceNodeRef> & { readonly kind: "unavailable" }>;
  readonly work_C_SourceNodeRef_: TirRecordVisitPlan<CapturedFact<SourceNodeRef>>;
  readonly work_HirMarkersCapture: TirRecordVisitPlan<HirMarkersCapture>;
  readonly work_Record_structMarker: TirRecordVisitPlan<NonNullable<HirMarkersCapture["struct"]>>;
  readonly work_Record_defaultValue: TirRecordVisitPlan<NonNullable<HirMarkersCapture["defaultValue"]>>;
  readonly work_HirFieldMarkerCapture: TirRecordVisitPlan<HirFieldMarkerCapture>;
  readonly work_HirCapturedType: TirRecordVisitPlan<HirCapturedType>;
  readonly work_HirAttributeCapture_builder_state: TirRecordVisitPlan<HirAttributeCapture & { readonly kind: "builder-state" }>;
  readonly work_HirAttributeCapture_application: TirRecordVisitPlan<HirAttributeCapture & { readonly kind: "application" }>;
  readonly work_Record_selectedMember: TirRecordVisitPlan<NonNullable<HirAttributeCapture["selectedMember"]>>;
  readonly work_HirSafetySelectionCapture_selected: TirRecordVisitPlan<HirSafetySelectionCapture & { readonly kind: "selected" }>;
  readonly work_HirSafetySelectionCapture_unavailable: TirRecordVisitPlan<HirSafetySelectionCapture & { readonly kind: "unavailable" }>;
  readonly work_HirSafetyCapture_operation_expression: TirRecordVisitPlan<HirSafetyCapture & { readonly operation: "expression" }>;
  readonly work_HirSafetyCapture_operation_remaining_block: TirRecordVisitPlan<HirSafetyCapture & { readonly operation: "remaining-block" }>;
  readonly work_HirSafetyCapture_operation_root: TirRecordVisitPlan<HirSafetyCapture & { readonly operation: "root" }>;
  readonly work_HirSafetyCapture_operation_select_member: TirRecordVisitPlan<HirSafetyCapture & { readonly operation: "select-member" }>;
  readonly work_HirSafetyCapture_operation_placement: TirRecordVisitPlan<HirSafetyCapture & { readonly operation: "placement" }>;
  readonly work_HirSafetyCapture_operation_apply: TirRecordVisitPlan<HirSafetyCapture & { readonly operation: "apply" }>;
  readonly work_HirArgumentPassingCapture_role_declaration: TirRecordVisitPlan<HirArgumentPassingCapture & { readonly role: "declaration" }>;
  readonly work_HirArgumentPassingCapture_role_argument: TirRecordVisitPlan<HirArgumentPassingCapture & { readonly role: "argument" }>;
  readonly work_HirAttributeCapture: TirRecordVisitPlan<HirAttributeCapture>;
  readonly work_HirSafetySelectionCapture: TirRecordVisitPlan<HirSafetySelectionCapture>;
  readonly work_HirSafetyCapture: TirRecordVisitPlan<HirSafetyCapture>;
  readonly work_HirArgumentPassingCapture: TirRecordVisitPlan<HirArgumentPassingCapture>;
  readonly work_C__def__available: TirRecordVisitPlan<CapturedFact<DefId | null> & { readonly kind: "available" }>;
  readonly work_C__def__unavailable: TirRecordVisitPlan<CapturedFact<DefId | null> & { readonly kind: "unavailable" }>;
  readonly work_C__def_: TirRecordVisitPlan<CapturedFact<DefId | null>>;
  readonly work_C_HirMarkersCapture__available: TirRecordVisitPlan<CapturedFact<HirMarkersCapture> & { readonly kind: "available" }>;
  readonly work_C_HirMarkersCapture__unavailable: TirRecordVisitPlan<CapturedFact<HirMarkersCapture> & { readonly kind: "unavailable" }>;
  readonly work_C_HirMarkersCapture_: TirRecordVisitPlan<CapturedFact<HirMarkersCapture>>;
  readonly work_C__HirAttributeCapture__available: TirRecordVisitPlan<CapturedFact<HirAttributeCapture | null> & { readonly kind: "available" }>;
  readonly work_C__HirAttributeCapture__unavailable: TirRecordVisitPlan<CapturedFact<HirAttributeCapture | null> & { readonly kind: "unavailable" }>;
  readonly work_C__HirAttributeCapture_: TirRecordVisitPlan<CapturedFact<HirAttributeCapture | null>>;
  readonly work_C__HirSafetyCapture__available: TirRecordVisitPlan<CapturedFact<HirSafetyCapture | null> & { readonly kind: "available" }>;
  readonly work_C__HirSafetyCapture__unavailable: TirRecordVisitPlan<CapturedFact<HirSafetyCapture | null> & { readonly kind: "unavailable" }>;
  readonly work_C__HirSafetyCapture_: TirRecordVisitPlan<CapturedFact<HirSafetyCapture | null>>;
  readonly work_C__HirArgumentPassingCapture__available: TirRecordVisitPlan<CapturedFact<HirArgumentPassingCapture | null> & { readonly kind: "available" }>;
  readonly work_C__HirArgumentPassingCapture__unavailable: TirRecordVisitPlan<CapturedFact<HirArgumentPassingCapture | null> & { readonly kind: "unavailable" }>;
  readonly work_C__HirArgumentPassingCapture_: TirRecordVisitPlan<CapturedFact<HirArgumentPassingCapture | null>>;
  readonly work_C__FlowState__available: TirRecordVisitPlan<HirCoreCapture["flowState"] & { readonly kind: "available" }>;
  readonly work_C__FlowState__unavailable: TirRecordVisitPlan<HirCoreCapture["flowState"] & { readonly kind: "unavailable" }>;
  readonly work_C__FlowState_: TirRecordVisitPlan<HirCoreCapture["flowState"]>;
  readonly work_C__HirFieldMarkerCapture___available: TirRecordVisitPlan<CapturedFact<readonly (HirFieldMarkerCapture)[]> & { readonly kind: "available" }>;
  readonly work_C__HirFieldMarkerCapture___unavailable: TirRecordVisitPlan<CapturedFact<readonly (HirFieldMarkerCapture)[]> & { readonly kind: "unavailable" }>;
  readonly work_C__HirFieldMarkerCapture__: TirRecordVisitPlan<CapturedFact<readonly (HirFieldMarkerCapture)[]>>;
  readonly work_C_t__available: TirRecordVisitPlan<CapturedFact<TyId> & { readonly kind: "available" }>;
  readonly work_C_t__unavailable: TirRecordVisitPlan<CapturedFact<TyId> & { readonly kind: "unavailable" }>;
  readonly work_C_t_: TirRecordVisitPlan<CapturedFact<TyId>>;
}

export const createCapturesVisits = (kernel: TirVisitKernel, read: CapturesTextReads): CapturesTextModel => {
  const { defineRecord } = kernel;
  const work_HirCoreCapture: TirRecordVisitPlan<HirCoreCapture> = defineRecord<HirCoreCapture>("HirCoreCapture", "HirCoreCapture", null, null, fields => fields
    .field("provider", value => work_C__def_.write(value.provider))
    .field("markers", value => work_C_HirMarkersCapture_.write(value.markers))
    .field("pointerType", value => read.work_C__HirPointerTypeCapture_.write(value.pointerType))
    .field("pointerOperation", value => read.work_C__HirPointerOperationCapture_.write(value.pointerOperation))
    .field("fieldBinding", value => work_C__HirFieldBindingCapture_.write(value.fieldBinding))
    .field("recordBinding", value => work_C__HirRecordBindingCapture_.write(value.recordBinding))
    .field("attribute", value => work_C__HirAttributeCapture_.write(value.attribute))
    .field("safety", value => work_C__HirSafetyCapture_.write(value.safety))
    .field("argumentPassing", value => work_C__HirArgumentPassingCapture_.write(value.argumentPassing))
    .field("flowState", value => work_C__FlowState_.write(value.flowState))
    .finish());
  const work_HirFieldBindingCapture: TirRecordVisitPlan<HirFieldBindingCapture> = defineRecord<HirFieldBindingCapture>("HirFieldBindingCapture", "HirFieldBindingCapture", null, null, fields => fields
    .field("occurrence", value => read.work_NodeRef.write(value.occurrence))
    .field("bindings", value => work_C_BindingVector_.write(value.bindings))
    .field("owner", value => work_C_t_.write(value.owner))
    .field("pointee", value => work_C_t_.write(value.pointee))
    .field("fieldExpression", value => read.work_NodeRef.write(value.fieldExpression))
    .field("field", value => work_C_SourceNodeRef_.write(value.field))
    .field("pointerExpression", value => read.work_NodeRef.write(value.pointerExpression))
    .finish());
  const work_HirRecordFieldBindingCapture: TirRecordVisitPlan<HirRecordFieldBindingCapture> = defineRecord<HirRecordFieldBindingCapture>("HirRecordFieldBindingCapture", "HirRecordFieldBindingCapture", null, null, fields => fields
    .field("expression", value => read.work_NodeRef.write(value.expression))
    .field("binding", value => read.work_NodeRef.write(value.binding))
    .finish());
  const work_HirRecordBindingCapture: TirRecordVisitPlan<HirRecordBindingCapture> = defineRecord<HirRecordBindingCapture>("HirRecordBindingCapture", "HirRecordBindingCapture", null, null, fields => fields
    .field("occurrence", value => read.work_NodeRef.write(value.occurrence))
    .field("bindings", value => work_C_BindingVector_.write(value.bindings))
    .field("source", value => work_C_t_.write(value.source))
    .field("layoutExpression", value => read.work_NodeRef.write(value.layoutExpression))
    .field("layout", value => work_C_SourceNodeRef_.write(value.layout))
    .field("fields", value => sequenceWork("[HirRecordFieldBindingCapture]", value.fields, actual => work_HirRecordFieldBindingCapture.write(actual)))
    .finish());
  const work_HirMarkersCapture: TirRecordVisitPlan<HirMarkersCapture> = defineRecord<HirMarkersCapture>("HirMarkersCapture", "HirMarkersCapture", null, null, fields => fields
    .field("struct", value => nullableWork(value.struct, actual => work_Record_structMarker.write(actual)))
    .field("field", value => nullableWork(value.field, actual => work_HirFieldMarkerCapture.write(actual)))
    .field("defaultValue", value => nullableWork(value.defaultValue, actual => work_Record_defaultValue.write(actual)))
    .field("jsString", value => scalarWork("boolean", value.jsString))
    .field("application", value => markerApplicationCapture.write(value.application))
    .finish());
  const markerApplication = defineRecord<HirMarkerApplication>("HirMarkerApplication", "HirMarkerApplication", null, null, fields => fields
    .field("role", value => scalarWork("MarkerRole", value.role))
    .field("occurrence", value => read.work_NodeRef.write(value.occurrence))
    .field("declaration", value => referenceWork("def", value.declaration))
    .finish());
  type AvailableMarkerApplication = Extract<HirMarkersCapture["application"], { readonly kind: "available" }>;
  const availableMarkerApplication = defineRecord<AvailableMarkerApplication>("C<?HirMarkerApplication>", "available", null, null, fields => fields
    .field("value", application => nullableWork(application.value, marker => markerApplication.write(marker)))
    .finish());
  const markerApplicationCapture = unionRecord<HirMarkersCapture["application"]>(value => value.kind === "available"
    ? availableMarkerApplication.write(value) : work_C__def__unavailable.write(value));
  const work_Record_structMarker: TirRecordVisitPlan<NonNullable<HirMarkersCapture["struct"]>> = defineRecord<NonNullable<HirMarkersCapture["struct"]>>("Record", "Record", null, null, fields => fields
    .field("valueType", value => scalarWork("boolean", value.valueType))
    .field("fields", value => work_C__HirFieldMarkerCapture__.write(value.fields))
    .finish());
  const work_Record_defaultValue: TirRecordVisitPlan<NonNullable<HirMarkersCapture["defaultValue"]>> = defineRecord<NonNullable<HirMarkersCapture["defaultValue"]>>("Record", "Record", null, null, fields => fields
    .field("typeNode", value => read.work_SourceNodeRef.write(value.typeNode))
    .field("type", value => work_C_t_.write(value.type))
    .finish());
  const work_HirFieldMarkerCapture: TirRecordVisitPlan<HirFieldMarkerCapture> = defineRecord<HirFieldMarkerCapture>("HirFieldMarkerCapture", "HirFieldMarkerCapture", null, null, fields => fields
    .field("name", value => scalarWork("string", value.name))
    .field("typeNode", value => read.work_SourceNodeRef.write(value.typeNode))
    .field("type", value => work_C_t_.write(value.type))
    .field("readonly", value => scalarWork("boolean", value.readonly))
    .finish());
  const work_HirCapturedType: TirRecordVisitPlan<HirCapturedType> = defineRecord<HirCapturedType>("HirCapturedType", "HirCapturedType", null, null, fields => fields
    .field("type", value => work_C_t_.write(value.type))
    .field("component", value => read.work_TypeComponent.write(value.component))
    .finish());
  const work_HirAttributeCapture_builder_state: TirRecordVisitPlan<HirAttributeCapture & { readonly kind: "builder-state" }> = defineRecord<HirAttributeCapture & { readonly kind: "builder-state" }>("HirAttributeCapture", "builder-state", null, null, fields => fields
    .field("occurrence", value => read.work_SourceNodeRef.write(value.occurrence))
    .field("applicationTarget", value => read.work_SourceNodeRef.write(value.applicationTarget))
    .field("selectedMember", value => nullableWork(value.selectedMember, actual => work_Record_selectedMember.write(actual)))
    .field("applicationMemberKind", value => nullableWork(value.applicationMemberKind, actual => scalarWork("AttributeMemberKind", actual)))
    .field("applicationPlacement", value => nullableWork(value.applicationPlacement, actual => scalarWork("AttributePlacement", actual)))
    .field("applicationParameterName", value => nullableWork(value.applicationParameterName, actual => scalarWork("string", actual)))
    .field("applicationTargetSpecifier", value => nullableWork(value.applicationTargetSpecifier, actual => scalarWork("string", actual)))
    .finish());
  const work_HirAttributeCapture_application: TirRecordVisitPlan<HirAttributeCapture & { readonly kind: "application" }> = defineRecord<HirAttributeCapture & { readonly kind: "application" }>("HirAttributeCapture", "application", null, null, fields => fields
    .field("occurrence", value => read.work_SourceNodeRef.write(value.occurrence))
    .field("applicationTarget", value => read.work_SourceNodeRef.write(value.applicationTarget))
    .field("selectedMember", value => nullableWork(value.selectedMember, actual => work_Record_selectedMember.write(actual)))
    .field("applicationMemberKind", value => nullableWork(value.applicationMemberKind, actual => scalarWork("AttributeMemberKind", actual)))
    .field("applicationPlacement", value => nullableWork(value.applicationPlacement, actual => scalarWork("AttributePlacement", actual)))
    .field("applicationParameterName", value => nullableWork(value.applicationParameterName, actual => scalarWork("string", actual)))
    .field("applicationTargetSpecifier", value => nullableWork(value.applicationTargetSpecifier, actual => scalarWork("string", actual)))
    .field("invocation", value => read.work_SourceNodeRef.write(value.invocation))
    .finish());
  const work_Record_selectedMember: TirRecordVisitPlan<NonNullable<HirAttributeCapture["selectedMember"]>> = defineRecord<NonNullable<HirAttributeCapture["selectedMember"]>>("Record", "Record", null, null, fields => fields
    .field("selectedDeclaration", value => nullableWork(value.selectedDeclaration, actual => read.work_SourceNodeRef.write(actual)))
    .field("declarations", value => sequenceWork("[SourceNodeRef]", value.declarations, actual => read.work_SourceNodeRef.write(actual)))
    .finish());
  const work_HirSafetySelectionCapture_selected: TirRecordVisitPlan<HirSafetySelectionCapture & { readonly kind: "selected" }> = defineRecord<HirSafetySelectionCapture & { readonly kind: "selected" }>("HirSafetySelectionCapture", "selected", null, null, fields => fields
    .field("expression", value => read.work_SourceNodeRef.write(value.expression))
    .field("declaration", value => nullableWork(value.declaration, actual => read.work_SourceNodeRef.write(actual)))
    .field("declarations", value => sequenceWork("[SourceNodeRef]", value.declarations, actual => read.work_SourceNodeRef.write(actual)))
    .finish());
  const work_HirSafetySelectionCapture_unavailable: TirRecordVisitPlan<HirSafetySelectionCapture & { readonly kind: "unavailable" }> = defineRecord<HirSafetySelectionCapture & { readonly kind: "unavailable" }>("HirSafetySelectionCapture", "unavailable", null, null, fields => fields
    .field("reason", value => scalarWork("SafetySelectionUnavailable", value.reason))
    .finish());
  const work_HirSafetyCapture_operation_expression: TirRecordVisitPlan<HirSafetyCapture & { readonly operation: "expression" }> = defineRecord<HirSafetyCapture & { readonly operation: "expression" }>("HirSafetyCapture", "HirSafetyCapture", null, null, fields => fields
    .field("occurrence", value => read.work_SourceNodeRef.write(value.occurrence))
    .field("provider", value => referenceWork("def", value.provider))
    .field("family", value => scalarWork("'unsafe-context", value.family))
    .field("operation", value => scalarWork("'expression", value.operation))
    .field("expression", value => read.work_SourceNodeRef.write(value.expression))
    .finish());
  const work_HirSafetyCapture_operation_remaining_block: TirRecordVisitPlan<HirSafetyCapture & { readonly operation: "remaining-block" }> = defineRecord<HirSafetyCapture & { readonly operation: "remaining-block" }>("HirSafetyCapture", "HirSafetyCapture", null, null, fields => fields
    .field("occurrence", value => read.work_SourceNodeRef.write(value.occurrence))
    .field("provider", value => referenceWork("def", value.provider))
    .field("family", value => scalarWork("'unsafe-context", value.family))
    .field("operation", value => scalarWork("'remaining-block", value.operation))
    .field("firstDirectStatement", value => scalarWork("boolean", value.firstDirectStatement))
    .finish());
  const work_HirSafetyCapture_operation_root: TirRecordVisitPlan<HirSafetyCapture & { readonly operation: "root" }> = defineRecord<HirSafetyCapture & { readonly operation: "root" }>("HirSafetyCapture", "HirSafetyCapture", null, null, fields => fields
    .field("occurrence", value => read.work_SourceNodeRef.write(value.occurrence))
    .field("provider", value => referenceWork("def", value.provider))
    .field("family", value => scalarWork("'safety", value.family))
    .field("operation", value => scalarWork("'root", value.operation))
    .field("form", value => scalarWork("SafetyRootForm", value.form))
    .field("target", value => nullableWork(value.target, actual => read.work_SourceNodeRef.write(actual)))
    .finish());
  const work_HirSafetyCapture_operation_select_member: TirRecordVisitPlan<HirSafetyCapture & { readonly operation: "select-member" }> = defineRecord<HirSafetyCapture & { readonly operation: "select-member" }>("HirSafetyCapture", "HirSafetyCapture", null, null, fields => fields
    .field("occurrence", value => read.work_SourceNodeRef.write(value.occurrence))
    .field("provider", value => referenceWork("def", value.provider))
    .field("family", value => scalarWork("'safety", value.family))
    .field("operation", value => scalarWork("'select-member", value.operation))
    .field("predecessor", value => nullableWork(value.predecessor, actual => read.work_SourceNodeRef.write(actual)))
    .field("memberKind", value => scalarWork("SafetyMemberKind", value.memberKind))
    .field("selection", value => work_HirSafetySelectionCapture.write(value.selection))
    .finish());
  const work_HirSafetyCapture_operation_placement: TirRecordVisitPlan<HirSafetyCapture & { readonly operation: "placement" }> = defineRecord<HirSafetyCapture & { readonly operation: "placement" }>("HirSafetyCapture", "HirSafetyCapture", null, null, fields => fields
    .field("occurrence", value => read.work_SourceNodeRef.write(value.occurrence))
    .field("provider", value => referenceWork("def", value.provider))
    .field("family", value => scalarWork("'safety", value.family))
    .field("operation", value => scalarWork("'placement", value.operation))
    .field("predecessor", value => nullableWork(value.predecessor, actual => read.work_SourceNodeRef.write(actual)))
    .field("placement", value => scalarWork("SafetyPlacement", value.placement))
    .finish());
  const work_HirSafetyCapture_operation_apply: TirRecordVisitPlan<HirSafetyCapture & { readonly operation: "apply" }> = defineRecord<HirSafetyCapture & { readonly operation: "apply" }>("HirSafetyCapture", "HirSafetyCapture", null, null, fields => fields
    .field("occurrence", value => read.work_SourceNodeRef.write(value.occurrence))
    .field("provider", value => referenceWork("def", value.provider))
    .field("family", value => scalarWork("'safety", value.family))
    .field("operation", value => scalarWork("'apply", value.operation))
    .field("predecessor", value => nullableWork(value.predecessor, actual => read.work_SourceNodeRef.write(actual)))
    .field("contract", value => scalarWork("SafetyContract", value.contract))
    .finish());
  const work_HirArgumentPassingCapture_role_declaration: TirRecordVisitPlan<HirArgumentPassingCapture & { readonly role: "declaration" }> = defineRecord<HirArgumentPassingCapture & { readonly role: "declaration" }>("HirArgumentPassingCapture", "HirArgumentPassingCapture", null, null, fields => fields
    .field("role", value => scalarWork("'declaration", value.role))
    .field("mode", value => scalarWork("PassingMode", value.mode))
    .finish());
  const work_HirArgumentPassingCapture_role_argument: TirRecordVisitPlan<HirArgumentPassingCapture & { readonly role: "argument" }> = defineRecord<HirArgumentPassingCapture & { readonly role: "argument" }>("HirArgumentPassingCapture", "HirArgumentPassingCapture", null, null, fields => fields
    .field("role", value => scalarWork("'argument", value.role))
    .field("mode", value => scalarWork("PassingMode", value.mode))
    .field("storageExpression", value => read.work_SourceNodeRef.write(value.storageExpression))
    .finish());
  const work_HirAttributeCapture: TirRecordVisitPlan<HirAttributeCapture> = unionRecord<HirAttributeCapture>((value: HirAttributeCapture): TirTypedRecordWork => {
    switch (value.kind) {
      case "builder-state": return work_HirAttributeCapture_builder_state.write(value);
      case "application": return work_HirAttributeCapture_application.write(value);
    }
  });
  const work_HirSafetySelectionCapture: TirRecordVisitPlan<HirSafetySelectionCapture> = unionRecord<HirSafetySelectionCapture>((value: HirSafetySelectionCapture): TirTypedRecordWork => {
    switch (value.kind) {
      case "selected": return work_HirSafetySelectionCapture_selected.write(value);
      case "unavailable": return work_HirSafetySelectionCapture_unavailable.write(value);
    }
  });
  const work_HirSafetyCapture: TirRecordVisitPlan<HirSafetyCapture> = unionRecord<HirSafetyCapture>((value: HirSafetyCapture): TirTypedRecordWork => {
    switch (value.operation) {
      case "expression": return work_HirSafetyCapture_operation_expression.write(value);
      case "remaining-block": return work_HirSafetyCapture_operation_remaining_block.write(value);
      case "root": return work_HirSafetyCapture_operation_root.write(value);
      case "select-member": return work_HirSafetyCapture_operation_select_member.write(value);
      case "placement": return work_HirSafetyCapture_operation_placement.write(value);
      case "apply": return work_HirSafetyCapture_operation_apply.write(value);
    }
  });
  const work_HirArgumentPassingCapture: TirRecordVisitPlan<HirArgumentPassingCapture> = unionRecord<HirArgumentPassingCapture>((value: HirArgumentPassingCapture): TirTypedRecordWork => {
    switch (value.role) {
      case "declaration": return work_HirArgumentPassingCapture_role_declaration.write(value);
      case "argument": return work_HirArgumentPassingCapture_role_argument.write(value);
    }
  });
  const work_C__def__available: TirRecordVisitPlan<CapturedFact<DefId | null> & { readonly kind: "available" }> = defineRecord<CapturedFact<DefId | null> & { readonly kind: "available" }>("C<?def>", "available", null, null, fields => fields
    .field("value", value => nullableWork(value.value, actual => referenceWork("def", actual)))
    .finish());
  const work_C__def__unavailable: TirRecordVisitPlan<CapturedFact<DefId | null> & { readonly kind: "unavailable" }> = defineRecord<CapturedFact<DefId | null> & { readonly kind: "unavailable" }>("C<?def>", "unavailable", null, null, fields => fields
    .field("reason", value => scalarWork("CaptureUnavailable", value.reason))
    .field("causes", value => sequenceWork("[Cause]", value.causes, actual => read.work_Cause.write(actual)))
    .finish());
  const work_C__def_: TirRecordVisitPlan<CapturedFact<DefId | null>> = unionRecord<CapturedFact<DefId | null>>((value: CapturedFact<DefId | null>): TirTypedRecordWork => {
    switch (value.kind) {
      case "available": return work_C__def__available.write(value);
      case "unavailable": return work_C__def__unavailable.write(value);
    }
  });
  const work_C_HirMarkersCapture__available: TirRecordVisitPlan<CapturedFact<HirMarkersCapture> & { readonly kind: "available" }> = defineRecord<CapturedFact<HirMarkersCapture> & { readonly kind: "available" }>("C<HirMarkersCapture>", "available", null, null, fields => fields
    .field("value", value => work_HirMarkersCapture.write(value.value))
    .finish());
  const work_C_HirMarkersCapture__unavailable: TirRecordVisitPlan<CapturedFact<HirMarkersCapture> & { readonly kind: "unavailable" }> = defineRecord<CapturedFact<HirMarkersCapture> & { readonly kind: "unavailable" }>("C<HirMarkersCapture>", "unavailable", null, null, fields => fields
    .field("reason", value => scalarWork("CaptureUnavailable", value.reason))
    .field("causes", value => sequenceWork("[Cause]", value.causes, actual => read.work_Cause.write(actual)))
    .finish());
  const work_C_HirMarkersCapture_: TirRecordVisitPlan<CapturedFact<HirMarkersCapture>> = unionRecord<CapturedFact<HirMarkersCapture>>((value: CapturedFact<HirMarkersCapture>): TirTypedRecordWork => {
    switch (value.kind) {
      case "available": return work_C_HirMarkersCapture__available.write(value);
      case "unavailable": return work_C_HirMarkersCapture__unavailable.write(value);
    }
  });
  const work_C__HirAttributeCapture__available: TirRecordVisitPlan<CapturedFact<HirAttributeCapture | null> & { readonly kind: "available" }> = defineRecord<CapturedFact<HirAttributeCapture | null> & { readonly kind: "available" }>("C<?HirAttributeCapture>", "available", null, null, fields => fields
    .field("value", value => nullableWork(value.value, actual => work_HirAttributeCapture.write(actual)))
    .finish());
  const work_C__HirAttributeCapture__unavailable: TirRecordVisitPlan<CapturedFact<HirAttributeCapture | null> & { readonly kind: "unavailable" }> = defineRecord<CapturedFact<HirAttributeCapture | null> & { readonly kind: "unavailable" }>("C<?HirAttributeCapture>", "unavailable", null, null, fields => fields
    .field("reason", value => scalarWork("CaptureUnavailable", value.reason))
    .field("causes", value => sequenceWork("[Cause]", value.causes, actual => read.work_Cause.write(actual)))
    .finish());
  const work_C__HirAttributeCapture_: TirRecordVisitPlan<CapturedFact<HirAttributeCapture | null>> = unionRecord<CapturedFact<HirAttributeCapture | null>>((value: CapturedFact<HirAttributeCapture | null>): TirTypedRecordWork => {
    switch (value.kind) {
      case "available": return work_C__HirAttributeCapture__available.write(value);
      case "unavailable": return work_C__HirAttributeCapture__unavailable.write(value);
    }
  });
  const work_C__HirSafetyCapture__available: TirRecordVisitPlan<CapturedFact<HirSafetyCapture | null> & { readonly kind: "available" }> = defineRecord<CapturedFact<HirSafetyCapture | null> & { readonly kind: "available" }>("C<?HirSafetyCapture>", "available", null, null, fields => fields
    .field("value", value => nullableWork(value.value, actual => work_HirSafetyCapture.write(actual)))
    .finish());
  const work_C__HirSafetyCapture__unavailable: TirRecordVisitPlan<CapturedFact<HirSafetyCapture | null> & { readonly kind: "unavailable" }> = defineRecord<CapturedFact<HirSafetyCapture | null> & { readonly kind: "unavailable" }>("C<?HirSafetyCapture>", "unavailable", null, null, fields => fields
    .field("reason", value => scalarWork("CaptureUnavailable", value.reason))
    .field("causes", value => sequenceWork("[Cause]", value.causes, actual => read.work_Cause.write(actual)))
    .finish());
  const work_C__HirSafetyCapture_: TirRecordVisitPlan<CapturedFact<HirSafetyCapture | null>> = unionRecord<CapturedFact<HirSafetyCapture | null>>((value: CapturedFact<HirSafetyCapture | null>): TirTypedRecordWork => {
    switch (value.kind) {
      case "available": return work_C__HirSafetyCapture__available.write(value);
      case "unavailable": return work_C__HirSafetyCapture__unavailable.write(value);
    }
  });
  const work_C__HirArgumentPassingCapture__available: TirRecordVisitPlan<CapturedFact<HirArgumentPassingCapture | null> & { readonly kind: "available" }> = defineRecord<CapturedFact<HirArgumentPassingCapture | null> & { readonly kind: "available" }>("C<?HirArgumentPassingCapture>", "available", null, null, fields => fields
    .field("value", value => nullableWork(value.value, actual => work_HirArgumentPassingCapture.write(actual)))
    .finish());
  const work_C__HirArgumentPassingCapture__unavailable: TirRecordVisitPlan<CapturedFact<HirArgumentPassingCapture | null> & { readonly kind: "unavailable" }> = defineRecord<CapturedFact<HirArgumentPassingCapture | null> & { readonly kind: "unavailable" }>("C<?HirArgumentPassingCapture>", "unavailable", null, null, fields => fields
    .field("reason", value => scalarWork("CaptureUnavailable", value.reason))
    .field("causes", value => sequenceWork("[Cause]", value.causes, actual => read.work_Cause.write(actual)))
    .finish());
  const work_C__HirArgumentPassingCapture_: TirRecordVisitPlan<CapturedFact<HirArgumentPassingCapture | null>> = unionRecord<CapturedFact<HirArgumentPassingCapture | null>>((value: CapturedFact<HirArgumentPassingCapture | null>): TirTypedRecordWork => {
    switch (value.kind) {
      case "available": return work_C__HirArgumentPassingCapture__available.write(value);
      case "unavailable": return work_C__HirArgumentPassingCapture__unavailable.write(value);
    }
  });
  const work_C__FlowState__available: TirRecordVisitPlan<HirCoreCapture["flowState"] & { readonly kind: "available" }> = defineRecord<HirCoreCapture["flowState"] & { readonly kind: "available" }>("C<?FlowState>", "available", null, null, fields => fields
    .field("value", value => nullableWork(value.value, actual => scalarWork("FlowState", actual)))
    .finish());
  const work_C__FlowState__unavailable: TirRecordVisitPlan<HirCoreCapture["flowState"] & { readonly kind: "unavailable" }> = defineRecord<HirCoreCapture["flowState"] & { readonly kind: "unavailable" }>("C<?FlowState>", "unavailable", null, null, fields => fields
    .field("reason", value => scalarWork("CaptureUnavailable", value.reason))
    .field("causes", value => sequenceWork("[Cause]", value.causes, actual => read.work_Cause.write(actual)))
    .finish());
  const work_C__FlowState_: TirRecordVisitPlan<HirCoreCapture["flowState"]> = unionRecord<HirCoreCapture["flowState"]>((value: HirCoreCapture["flowState"]): TirTypedRecordWork => {
    switch (value.kind) {
      case "available": return work_C__FlowState__available.write(value);
      case "unavailable": return work_C__FlowState__unavailable.write(value);
    }
  });
  const work_C__HirFieldMarkerCapture___available: TirRecordVisitPlan<CapturedFact<readonly (HirFieldMarkerCapture)[]> & { readonly kind: "available" }> = defineRecord<CapturedFact<readonly (HirFieldMarkerCapture)[]> & { readonly kind: "available" }>("C<[HirFieldMarkerCapture]>", "available", null, null, fields => fields
    .field("value", value => sequenceWork("[HirFieldMarkerCapture]", value.value, actual => work_HirFieldMarkerCapture.write(actual)))
    .finish());
  const work_C__HirFieldMarkerCapture___unavailable: TirRecordVisitPlan<CapturedFact<readonly (HirFieldMarkerCapture)[]> & { readonly kind: "unavailable" }> = defineRecord<CapturedFact<readonly (HirFieldMarkerCapture)[]> & { readonly kind: "unavailable" }>("C<[HirFieldMarkerCapture]>", "unavailable", null, null, fields => fields
    .field("reason", value => scalarWork("CaptureUnavailable", value.reason))
    .field("causes", value => sequenceWork("[Cause]", value.causes, actual => read.work_Cause.write(actual)))
    .finish());
  const work_C__HirFieldMarkerCapture__: TirRecordVisitPlan<CapturedFact<readonly (HirFieldMarkerCapture)[]>> = unionRecord<CapturedFact<readonly (HirFieldMarkerCapture)[]>>((value: CapturedFact<readonly (HirFieldMarkerCapture)[]>): TirTypedRecordWork => {
    switch (value.kind) {
      case "available": return work_C__HirFieldMarkerCapture___available.write(value);
      case "unavailable": return work_C__HirFieldMarkerCapture___unavailable.write(value);
    }
  });
  const work_C_t__available: TirRecordVisitPlan<CapturedFact<TyId> & { readonly kind: "available" }> = defineRecord<CapturedFact<TyId> & { readonly kind: "available" }>("C<t>", "available", null, null, fields => fields
    .field("value", value => referenceWork("t", value.value))
    .finish());
  const work_C_t__unavailable: TirRecordVisitPlan<CapturedFact<TyId> & { readonly kind: "unavailable" }> = defineRecord<CapturedFact<TyId> & { readonly kind: "unavailable" }>("C<t>", "unavailable", null, null, fields => fields
    .field("reason", value => scalarWork("CaptureUnavailable", value.reason))
    .field("causes", value => sequenceWork("[Cause]", value.causes, actual => read.work_Cause.write(actual)))
    .finish());
  const work_C_t_: TirRecordVisitPlan<CapturedFact<TyId>> = unionRecord<CapturedFact<TyId>>((value: CapturedFact<TyId>): TirTypedRecordWork => {
    switch (value.kind) {
      case "available": return work_C_t__available.write(value);
      case "unavailable": return work_C_t__unavailable.write(value);
    }
  });
  const work_C__HirFieldBindingCapture__available: TirRecordVisitPlan<CapturedFact<HirFieldBindingCapture | null> & { readonly kind: "available" }> = defineRecord<CapturedFact<HirFieldBindingCapture | null> & { readonly kind: "available" }>("C<?HirFieldBindingCapture>", "available", null, null, fields => fields
    .field("value", value => nullableWork(value.value, actual => work_HirFieldBindingCapture.write(actual)))
    .finish());
  const work_C__HirFieldBindingCapture__unavailable: TirRecordVisitPlan<CapturedFact<HirFieldBindingCapture | null> & { readonly kind: "unavailable" }> = defineRecord<CapturedFact<HirFieldBindingCapture | null> & { readonly kind: "unavailable" }>("C<?HirFieldBindingCapture>", "unavailable", null, null, fields => fields
    .field("reason", value => scalarWork("CaptureUnavailable", value.reason))
    .field("causes", value => sequenceWork("[Cause]", value.causes, actual => read.work_Cause.write(actual)))
    .finish());
  const work_C__HirFieldBindingCapture_: TirRecordVisitPlan<CapturedFact<HirFieldBindingCapture | null>> = unionRecord<CapturedFact<HirFieldBindingCapture | null>>((value: CapturedFact<HirFieldBindingCapture | null>): TirTypedRecordWork => {
    switch (value.kind) {
      case "available": return work_C__HirFieldBindingCapture__available.write(value);
      case "unavailable": return work_C__HirFieldBindingCapture__unavailable.write(value);
    }
  });
  const work_C__HirRecordBindingCapture__available: TirRecordVisitPlan<CapturedFact<HirRecordBindingCapture | null> & { readonly kind: "available" }> = defineRecord<CapturedFact<HirRecordBindingCapture | null> & { readonly kind: "available" }>("C<?HirRecordBindingCapture>", "available", null, null, fields => fields
    .field("value", value => nullableWork(value.value, actual => work_HirRecordBindingCapture.write(actual)))
    .finish());
  const work_C__HirRecordBindingCapture__unavailable: TirRecordVisitPlan<CapturedFact<HirRecordBindingCapture | null> & { readonly kind: "unavailable" }> = defineRecord<CapturedFact<HirRecordBindingCapture | null> & { readonly kind: "unavailable" }>("C<?HirRecordBindingCapture>", "unavailable", null, null, fields => fields
    .field("reason", value => scalarWork("CaptureUnavailable", value.reason))
    .field("causes", value => sequenceWork("[Cause]", value.causes, actual => read.work_Cause.write(actual)))
    .finish());
  const work_C__HirRecordBindingCapture_: TirRecordVisitPlan<CapturedFact<HirRecordBindingCapture | null>> = unionRecord<CapturedFact<HirRecordBindingCapture | null>>((value: CapturedFact<HirRecordBindingCapture | null>): TirTypedRecordWork => {
    switch (value.kind) {
      case "available": return work_C__HirRecordBindingCapture__available.write(value);
      case "unavailable": return work_C__HirRecordBindingCapture__unavailable.write(value);
    }
  });
  const work_C_BindingVector__available: TirRecordVisitPlan<CapturedFact<BindingVector> & { readonly kind: "available" }> = defineRecord<CapturedFact<BindingVector> & { readonly kind: "available" }>("C<BindingVector>", "available", null, null, fields => fields
    .field("value", value => read.work_BindingVector.write(value.value))
    .finish());
  const work_C_BindingVector__unavailable: TirRecordVisitPlan<CapturedFact<BindingVector> & { readonly kind: "unavailable" }> = defineRecord<CapturedFact<BindingVector> & { readonly kind: "unavailable" }>("C<BindingVector>", "unavailable", null, null, fields => fields
    .field("reason", value => scalarWork("CaptureUnavailable", value.reason))
    .field("causes", value => sequenceWork("[Cause]", value.causes, actual => read.work_Cause.write(actual)))
    .finish());
  const work_C_BindingVector_: TirRecordVisitPlan<CapturedFact<BindingVector>> = unionRecord<CapturedFact<BindingVector>>((value: CapturedFact<BindingVector>): TirTypedRecordWork => {
    switch (value.kind) {
      case "available": return work_C_BindingVector__available.write(value);
      case "unavailable": return work_C_BindingVector__unavailable.write(value);
    }
  });
  const work_C_SourceNodeRef__available: TirRecordVisitPlan<CapturedFact<SourceNodeRef> & { readonly kind: "available" }> = defineRecord<CapturedFact<SourceNodeRef> & { readonly kind: "available" }>("C<SourceNodeRef>", "available", null, null, fields => fields
    .field("value", value => read.work_SourceNodeRef.write(value.value))
    .finish());
  const work_C_SourceNodeRef__unavailable: TirRecordVisitPlan<CapturedFact<SourceNodeRef> & { readonly kind: "unavailable" }> = defineRecord<CapturedFact<SourceNodeRef> & { readonly kind: "unavailable" }>("C<SourceNodeRef>", "unavailable", null, null, fields => fields
    .field("reason", value => scalarWork("CaptureUnavailable", value.reason))
    .field("causes", value => sequenceWork("[Cause]", value.causes, actual => read.work_Cause.write(actual)))
    .finish());
  const work_C_SourceNodeRef_: TirRecordVisitPlan<CapturedFact<SourceNodeRef>> = unionRecord<CapturedFact<SourceNodeRef>>((value: CapturedFact<SourceNodeRef>): TirTypedRecordWork => {
    switch (value.kind) {
      case "available": return work_C_SourceNodeRef__available.write(value);
      case "unavailable": return work_C_SourceNodeRef__unavailable.write(value);
    }
  });
  return { work_HirCoreCapture, work_HirFieldBindingCapture, work_HirRecordFieldBindingCapture, work_HirRecordBindingCapture, work_C__HirFieldBindingCapture__available, work_C__HirFieldBindingCapture__unavailable, work_C__HirFieldBindingCapture_, work_C__HirRecordBindingCapture__available, work_C__HirRecordBindingCapture__unavailable, work_C__HirRecordBindingCapture_, work_C_BindingVector__available, work_C_BindingVector__unavailable, work_C_BindingVector_, work_C_SourceNodeRef__available, work_C_SourceNodeRef__unavailable, work_C_SourceNodeRef_, work_HirMarkersCapture, work_Record_structMarker, work_Record_defaultValue, work_HirFieldMarkerCapture, work_HirCapturedType, work_HirAttributeCapture_builder_state, work_HirAttributeCapture_application, work_Record_selectedMember, work_HirSafetySelectionCapture_selected, work_HirSafetySelectionCapture_unavailable, work_HirSafetyCapture_operation_expression, work_HirSafetyCapture_operation_remaining_block, work_HirSafetyCapture_operation_root, work_HirSafetyCapture_operation_select_member, work_HirSafetyCapture_operation_placement, work_HirSafetyCapture_operation_apply, work_HirArgumentPassingCapture_role_declaration, work_HirArgumentPassingCapture_role_argument, work_HirAttributeCapture, work_HirSafetySelectionCapture, work_HirSafetyCapture, work_HirArgumentPassingCapture, work_C__def__available, work_C__def__unavailable, work_C__def_, work_C_HirMarkersCapture__available, work_C_HirMarkersCapture__unavailable, work_C_HirMarkersCapture_, work_C__HirAttributeCapture__available, work_C__HirAttributeCapture__unavailable, work_C__HirAttributeCapture_, work_C__HirSafetyCapture__available, work_C__HirSafetyCapture__unavailable, work_C__HirSafetyCapture_, work_C__HirArgumentPassingCapture__available, work_C__HirArgumentPassingCapture__unavailable, work_C__HirArgumentPassingCapture_, work_C__FlowState__available, work_C__FlowState__unavailable, work_C__FlowState_, work_C__HirFieldMarkerCapture___available, work_C__HirFieldMarkerCapture___unavailable, work_C__HirFieldMarkerCapture__, work_C_t__available, work_C_t__unavailable, work_C_t_ };
};
