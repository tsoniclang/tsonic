import { unionRecord } from "./visit-layouts.js";
import type { TirRecordVisitPlan } from "./visit-layouts.js";
import type {
  TypedPhase
} from "./contract.js";
import type {
  ArtifactBindings, BindingVector, BodyInstance, CategoryEvidence, ComponentSelector, ConstructionDefinition, ExactRational, LiteralValue, MemberKey, MemberOrigin, NumericEvidence, PointerEvidence, SelfBinding, SumArmRole, SumEvidence, SumFamily, TypeBinding, TypeComponent, TypeEvidence, TypeParameter
} from "../ir-types/contract.js";
import type {
  Derivation, ItemNodeRef, LibraryModuleIdentity, LocalRef, NodeRef, Origin, SourceNodeRef
} from "../ids/contract.js";
import type {
  CheckJsDirective, CommentDirective, CommentRange, DeclarationTarget, HirAttribute, HirCallableEndpoint, HirLexicalScope, ImportTarget, ModifierList, Pragma, PragmaArgument, PragmaArguments, TextRange
} from "../ir-hir/contract.js";
import type {
  Diagnostic, DiagnosticCode, DiagnosticFix, DiagnosticSite, MessageArgument, RelatedDiagnostic, TextEdit
} from "../diag/contract.js";
import type { TirVisitKernel, TirTypedRecordWork } from "./visit-layouts.js";
import { scalarWork, referenceWork, syntaxReference, nullableWork, sequenceWork } from "./visit-layouts.js";

export interface TypeValuesVisitModel {
  readonly work_DeclarationTarget_local: TirRecordVisitPlan<DeclarationTarget & { readonly kind: "local" }>;
  readonly work_DeclarationTarget_definition: TirRecordVisitPlan<DeclarationTarget & { readonly kind: "definition" }>;
  readonly work_ArtifactBindings_parametric: TirRecordVisitPlan<ArtifactBindings & { readonly kind: "parametric" }>;
  readonly work_ArtifactBindings_instantiated: TirRecordVisitPlan<ArtifactBindings & { readonly kind: "instantiated" }>;
  readonly work_BindingVector: TirRecordVisitPlan<BindingVector>;
  readonly work_TypeBinding_bound: TirRecordVisitPlan<TypeBinding & { readonly kind: "bound" }>;
  readonly work_TypeBinding_rigid: TirRecordVisitPlan<TypeBinding & { readonly kind: "rigid" }>;
  readonly work_SelfBinding_bound: TirRecordVisitPlan<SelfBinding & { readonly kind: "bound" }>;
  readonly work_SelfBinding_rigid: TirRecordVisitPlan<SelfBinding & { readonly kind: "rigid" }>;
  readonly work_TypeParameter: TirRecordVisitPlan<TypeParameter>;
  readonly work_BodyInstance: TirRecordVisitPlan<BodyInstance>;
  readonly work_ExactRational: TirRecordVisitPlan<ExactRational>;
  readonly work_NodeRef: TirRecordVisitPlan<NodeRef>;
  readonly work_ItemNodeRef: TirRecordVisitPlan<ItemNodeRef>;
  readonly work_SourceNodeRef_body: TirRecordVisitPlan<SourceNodeRef & { readonly kind: "body" }>;
  readonly work_SourceNodeRef_item: TirRecordVisitPlan<SourceNodeRef & { readonly kind: "item" }>;
  readonly work_LocalRef: TirRecordVisitPlan<LocalRef>;
  readonly work_Origin: TirRecordVisitPlan<Origin>;
  readonly work_Derivation_lowering: TirRecordVisitPlan<Derivation & { readonly kind: "lowering" }>;
  readonly work_Derivation_expansion: TirRecordVisitPlan<Derivation & { readonly kind: "expansion" }>;
  readonly work_HirLexicalScope: TirRecordVisitPlan<HirLexicalScope>;
  readonly work_HirAttribute: TirRecordVisitPlan<HirAttribute>;
  readonly work_HirCallableEndpoint: TirRecordVisitPlan<HirCallableEndpoint>;
  readonly work_ImportTarget_target_project: TirRecordVisitPlan<ImportTarget & { readonly target: "project" }>;
  readonly work_ImportTarget_target_library: TirRecordVisitPlan<ImportTarget & { readonly target: "library" }>;
  readonly work_LibraryModuleIdentity: TirRecordVisitPlan<LibraryModuleIdentity>;
  readonly work_MemberKey_text: TirRecordVisitPlan<MemberKey & { readonly kind: "text" }>;
  readonly work_MemberKey_number: TirRecordVisitPlan<MemberKey & { readonly kind: "number" }>;
  readonly work_MemberKey_symbol: TirRecordVisitPlan<MemberKey & { readonly kind: "symbol" }>;
  readonly work_MemberOrigin_declared: TirRecordVisitPlan<MemberOrigin & { readonly kind: "declared" }>;
  readonly work_MemberOrigin_class_prototype: TirRecordVisitPlan<MemberOrigin & { readonly kind: "class-prototype" }>;
  readonly work_MemberOrigin_mapped: TirRecordVisitPlan<MemberOrigin & { readonly kind: "mapped" }>;
  readonly work_TypeComponent: TirRecordVisitPlan<TypeComponent>;
  readonly work_ComponentSelector_class_value: TirRecordVisitPlan<ComponentSelector & { readonly kind: "class-value" }>;
  readonly work_ComponentSelector_construction_argument: TirRecordVisitPlan<ComponentSelector & { readonly kind: "construction-argument" }>;
  readonly work_ComponentSelector_optional_value: TirRecordVisitPlan<ComponentSelector & { readonly kind: "optional-value" }>;
  readonly work_ComponentSelector_array_element: TirRecordVisitPlan<ComponentSelector & { readonly kind: "array-element" }>;
  readonly work_ComponentSelector_tuple_element: TirRecordVisitPlan<ComponentSelector & { readonly kind: "tuple-element" }>;
  readonly work_ComponentSelector_union_member: TirRecordVisitPlan<ComponentSelector & { readonly kind: "union-member" | "argument-place" | "parameter-place" }>;
  readonly work_ComponentSelector_argument_place: TirRecordVisitPlan<ComponentSelector & { readonly kind: "union-member" | "argument-place" | "parameter-place" }>;
  readonly work_ComponentSelector_parameter_place: TirRecordVisitPlan<ComponentSelector & { readonly kind: "union-member" | "argument-place" | "parameter-place" }>;
  readonly work_ComponentSelector_intersection_member: TirRecordVisitPlan<ComponentSelector & { readonly kind: "intersection-member" }>;
  readonly work_ComponentSelector_intersection_result: TirRecordVisitPlan<ComponentSelector & { readonly kind: "intersection-result" }>;
  readonly work_ComponentSelector_argument_tail: TirRecordVisitPlan<ComponentSelector & { readonly kind: "argument-tail" | "parameter-tail" }>;
  readonly work_ComponentSelector_parameter_tail: TirRecordVisitPlan<ComponentSelector & { readonly kind: "argument-tail" | "parameter-tail" }>;
  readonly work_ComponentSelector_member: TirRecordVisitPlan<ComponentSelector & { readonly kind: "member" }>;
  readonly work_ComponentSelector_index_key: TirRecordVisitPlan<ComponentSelector & { readonly kind: "index-key" | "index-value" }>;
  readonly work_ComponentSelector_index_value: TirRecordVisitPlan<ComponentSelector & { readonly kind: "index-key" | "index-value" }>;
  readonly work_ComponentSelector_projection_source: TirRecordVisitPlan<ComponentSelector & { readonly kind: "projection-source" }>;
  readonly work_ComponentSelector_parameter: TirRecordVisitPlan<ComponentSelector & { readonly kind: "parameter" }>;
  readonly work_ComponentSelector_receiver: TirRecordVisitPlan<ComponentSelector & { readonly kind: "receiver" }>;
  readonly work_ComponentSelector_signature_tail: TirRecordVisitPlan<ComponentSelector & { readonly kind: "signature-tail" }>;
  readonly work_ComponentSelector_tuple_slice: TirRecordVisitPlan<ComponentSelector & { readonly kind: "tuple-slice" }>;
  readonly work_ComponentSelector_result: TirRecordVisitPlan<ComponentSelector & { readonly kind: "result" }>;
  readonly work_ComponentSelector_type_argument: TirRecordVisitPlan<ComponentSelector & { readonly kind: "type-argument" }>;
  readonly work_ComponentSelector_sum_arm: TirRecordVisitPlan<ComponentSelector & { readonly kind: "sum-arm" }>;
  readonly work_ComponentSelector_awaited: TirRecordVisitPlan<ComponentSelector & { readonly kind: "awaited" }>;
  readonly work_ConstructionDefinition: TirRecordVisitPlan<ConstructionDefinition>;
  readonly work_SumFamily: TirRecordVisitPlan<SumFamily>;
  readonly work_SumArmRole: TirRecordVisitPlan<SumArmRole>;
  readonly work_TypeEvidence: TirRecordVisitPlan<TypeEvidence>;
  readonly work_CategoryEvidence_known: TirRecordVisitPlan<CategoryEvidence & { readonly kind: "known" }>;
  readonly work_CategoryEvidence_parameter: TirRecordVisitPlan<CategoryEvidence & { readonly kind: "parameter" }>;
  readonly work_CategoryEvidence_choice: TirRecordVisitPlan<CategoryEvidence & { readonly kind: "choice" }>;
  readonly work_CategoryEvidence_dynamic: TirRecordVisitPlan<CategoryEvidence & { readonly kind: "dynamic" }>;
  readonly work_NumericEvidence: TirRecordVisitPlan<NumericEvidence>;
  readonly work_SumEvidence: TirRecordVisitPlan<SumEvidence>;
  readonly work_PointerEvidence_raw_address: TirRecordVisitPlan<PointerEvidence & { readonly kind: "raw-address" }>;
  readonly work_PointerEvidence_typed_location: TirRecordVisitPlan<PointerEvidence & { readonly kind: "typed-location" }>;
  readonly work_PointerEvidence_native_pointer: TirRecordVisitPlan<PointerEvidence & { readonly kind: "native-pointer" }>;
  readonly work_PointerEvidence_function_pointer: TirRecordVisitPlan<PointerEvidence & { readonly kind: "function-pointer" }>;
  readonly work_LiteralValue_number: TirRecordVisitPlan<LiteralValue & { readonly kind: "number" }>;
  readonly work_LiteralValue_bigint: TirRecordVisitPlan<LiteralValue & { readonly kind: "bigint" }>;
  readonly work_LiteralValue_string: TirRecordVisitPlan<LiteralValue & { readonly kind: "string" }>;
  readonly work_LiteralValue_boolean: TirRecordVisitPlan<LiteralValue & { readonly kind: "boolean" }>;
  readonly work_LiteralValue_absence: TirRecordVisitPlan<LiteralValue & { readonly kind: "absence" }>;
  readonly work_LiteralValue_unique_symbol: TirRecordVisitPlan<LiteralValue & { readonly kind: "unique-symbol" }>;
  readonly work_Diagnostic: TirRecordVisitPlan<Diagnostic>;
  readonly work_DiagnosticCode_host: TirRecordVisitPlan<DiagnosticCode & { readonly kind: "host" }>;
  readonly work_DiagnosticCode_checker: TirRecordVisitPlan<DiagnosticCode & { readonly kind: "checker" }>;
  readonly work_DiagnosticCode_extension: TirRecordVisitPlan<DiagnosticCode & { readonly kind: "extension" }>;
  readonly work_DiagnosticSite_source: TirRecordVisitPlan<DiagnosticSite & { readonly kind: "source" }>;
  readonly work_DiagnosticSite_file: TirRecordVisitPlan<DiagnosticSite & { readonly kind: "file" }>;
  readonly work_DiagnosticSite_none: TirRecordVisitPlan<DiagnosticSite & { readonly kind: "none" }>;
  readonly work_MessageArgument_text: TirRecordVisitPlan<MessageArgument & { readonly kind: "text" }>;
  readonly work_MessageArgument_integer: TirRecordVisitPlan<MessageArgument & { readonly kind: "integer" }>;
  readonly work_MessageArgument_number: TirRecordVisitPlan<MessageArgument & { readonly kind: "number" }>;
  readonly work_MessageArgument_origin: TirRecordVisitPlan<MessageArgument & { readonly kind: "origin" }>;
  readonly work_RelatedDiagnostic: TirRecordVisitPlan<RelatedDiagnostic>;
  readonly work_DiagnosticFix: TirRecordVisitPlan<DiagnosticFix>;
  readonly work_TextEdit: TirRecordVisitPlan<TextEdit>;
  readonly work_ModifierList: TirRecordVisitPlan<ModifierList<TypedPhase>>;
  readonly work_TextRange: TirRecordVisitPlan<TextRange>;
  readonly work_CommentDirective: TirRecordVisitPlan<CommentDirective>;
  readonly work_CommentRange: TirRecordVisitPlan<CommentRange>;
  readonly work_PragmaArgument: TirRecordVisitPlan<PragmaArgument>;
  readonly work_Pragma: TirRecordVisitPlan<Pragma>;
  readonly work_PragmaArguments: TirRecordVisitPlan<PragmaArguments>;
  readonly work_CheckJsDirective: TirRecordVisitPlan<CheckJsDirective>;
  readonly work_DeclarationTarget: TirRecordVisitPlan<DeclarationTarget>;
  readonly work_ArtifactBindings: TirRecordVisitPlan<ArtifactBindings>;
  readonly work_TypeBinding: TirRecordVisitPlan<TypeBinding>;
  readonly work_SelfBinding: TirRecordVisitPlan<SelfBinding>;
  readonly work_SourceNodeRef: TirRecordVisitPlan<SourceNodeRef>;
  readonly work_Derivation: TirRecordVisitPlan<Derivation>;
  readonly work_ImportTarget: TirRecordVisitPlan<ImportTarget>;
  readonly work_MemberKey: TirRecordVisitPlan<MemberKey>;
  readonly work_MemberOrigin: TirRecordVisitPlan<MemberOrigin>;
  readonly work_ComponentSelector: TirRecordVisitPlan<ComponentSelector>;
  readonly work_CategoryEvidence: TirRecordVisitPlan<CategoryEvidence>;
  readonly work_PointerEvidence: TirRecordVisitPlan<PointerEvidence>;
  readonly work_LiteralValue: TirRecordVisitPlan<LiteralValue>;
  readonly work_DiagnosticCode: TirRecordVisitPlan<DiagnosticCode>;
  readonly work_DiagnosticSite: TirRecordVisitPlan<DiagnosticSite>;
  readonly work_MessageArgument: TirRecordVisitPlan<MessageArgument>;
}

export const createTypeValuesVisits = (kernel: TirVisitKernel): TypeValuesVisitModel => {
  const { defineRecord, pragmaArguments } = kernel;
  const work_DeclarationTarget_local: TirRecordVisitPlan<DeclarationTarget & { readonly kind: "local" }> = defineRecord<DeclarationTarget & { readonly kind: "local" }>("DeclarationTarget", "local", null, null, fields => fields
    .field("local", value => work_LocalRef.write(value.local))
    .finish());
  const work_DeclarationTarget_definition: TirRecordVisitPlan<DeclarationTarget & { readonly kind: "definition" }> = defineRecord<DeclarationTarget & { readonly kind: "definition" }>("DeclarationTarget", "definition", null, null, fields => fields
    .field("definition", value => referenceWork("def", value.definition))
    .finish());
  const work_ArtifactBindings_parametric: TirRecordVisitPlan<ArtifactBindings & { readonly kind: "parametric" }> = defineRecord<ArtifactBindings & { readonly kind: "parametric" }>("ArtifactBindings", "parametric", null, null, fields => fields
    .finish());
  const work_ArtifactBindings_instantiated: TirRecordVisitPlan<ArtifactBindings & { readonly kind: "instantiated" }> = defineRecord<ArtifactBindings & { readonly kind: "instantiated" }>("ArtifactBindings", "instantiated", null, null, fields => fields
    .field("bindings", value => work_BindingVector.write(value.bindings))
    .finish());
  const work_BindingVector: TirRecordVisitPlan<BindingVector> = defineRecord<BindingVector>("BindingVector", "BindingVector", null, value => ({ kind: "binding", value }), fields => fields
    .field("classBindings", value => sequenceWork("[TypeBinding]", value.classBindings, actual => work_TypeBinding.write(actual)))
    .field("methodBindings", value => sequenceWork("[TypeBinding]", value.methodBindings, actual => work_TypeBinding.write(actual)))
    .field("capturedBindings", value => sequenceWork("[TypeBinding]", value.capturedBindings, actual => work_TypeBinding.write(actual)))
    .field("selfBindings", value => sequenceWork("[SelfBinding]", value.selfBindings, actual => work_SelfBinding.write(actual)))
    .finish());
  const work_TypeBinding_bound: TirRecordVisitPlan<TypeBinding & { readonly kind: "bound" }> = defineRecord<TypeBinding & { readonly kind: "bound" }>("TypeBinding", "bound", null, null, fields => fields
    .field("parameter", value => referenceWork("def", value.parameter))
    .field("type", value => referenceWork("t", value.type))
    .finish());
  const work_TypeBinding_rigid: TirRecordVisitPlan<TypeBinding & { readonly kind: "rigid" }> = defineRecord<TypeBinding & { readonly kind: "rigid" }>("TypeBinding", "rigid", null, null, fields => fields
    .field("parameter", value => referenceWork("def", value.parameter))
    .finish());
  const work_SelfBinding_bound: TirRecordVisitPlan<SelfBinding & { readonly kind: "bound" }> = defineRecord<SelfBinding & { readonly kind: "bound" }>("SelfBinding", "bound", null, null, fields => fields
    .field("owner", value => referenceWork("def", value.owner))
    .field("type", value => referenceWork("t", value.type))
    .finish());
  const work_SelfBinding_rigid: TirRecordVisitPlan<SelfBinding & { readonly kind: "rigid" }> = defineRecord<SelfBinding & { readonly kind: "rigid" }>("SelfBinding", "rigid", null, null, fields => fields
    .field("owner", value => referenceWork("def", value.owner))
    .finish());
  const work_TypeParameter: TirRecordVisitPlan<TypeParameter> = defineRecord<TypeParameter>("TypeParameter", "TypeParameter", null, null, fields => fields
    .field("declaration", value => referenceWork("def", value.declaration))
    .field("constraint", value => nullableWork(value.constraint, actual => referenceWork("t", actual)))
    .field("default", value => nullableWork(value.default, actual => referenceWork("t", actual)))
    .finish());
  const work_BodyInstance: TirRecordVisitPlan<BodyInstance> = defineRecord<BodyInstance>("BodyInstance", "BodyInstance", null, null, fields => fields
    .field("body", value => scalarWork("body", value.body))
    .field("bindings", value => work_ArtifactBindings.write(value.bindings))
    .finish());
  const work_ExactRational: TirRecordVisitPlan<ExactRational> = defineRecord<ExactRational>("ExactRational", "ExactRational", null, null, fields => fields
    .field("numerator", value => scalarWork("bigint", value.numerator))
    .field("denominator", value => scalarWork("bigint", value.denominator))
    .field("negativeZero", value => scalarWork("boolean", value.negativeZero))
    .finish());
  const work_NodeRef: TirRecordVisitPlan<NodeRef> = defineRecord<NodeRef>("NodeRef", "NodeRef", null, value => ({ kind: "node-reference", value }), fields => fields
    .field("body", value => scalarWork("body", value.body))
    .field("node", value => referenceWork("n", value.node))
    .finish());
  const work_ItemNodeRef: TirRecordVisitPlan<ItemNodeRef> = defineRecord<ItemNodeRef>("ItemNodeRef", "ItemNodeRef", null, null, fields => fields
    .field("owner", value => referenceWork("def", value.owner))
    .field("node", value => referenceWork("n", value.node))
    .finish());
  const work_SourceNodeRef_body: TirRecordVisitPlan<SourceNodeRef & { readonly kind: "body" }> = defineRecord<SourceNodeRef & { readonly kind: "body" }>("SourceNodeRef", "body", null, value => ({ kind: "source-reference", value }), fields => fields
    .field("value", value => work_NodeRef.write(value.value))
    .finish());
  const work_SourceNodeRef_item: TirRecordVisitPlan<SourceNodeRef & { readonly kind: "item" }> = defineRecord<SourceNodeRef & { readonly kind: "item" }>("SourceNodeRef", "item", null, value => ({ kind: "source-reference", value }), fields => fields
    .field("value", value => work_ItemNodeRef.write(value.value))
    .finish());
  const work_LocalRef: TirRecordVisitPlan<LocalRef> = defineRecord<LocalRef>("LocalRef", "LocalRef", null, value => ({ kind: "local-reference", value }), fields => fields
    .field("body", value => scalarWork("body", value.body))
    .field("local", value => referenceWork("l", value.local))
    .finish());
  const work_Origin: TirRecordVisitPlan<Origin> = defineRecord<Origin>("Origin", "Origin", null, null, fields => fields
    .field("module", value => scalarWork("mod", value.module))
    .field("start", value => scalarWork("number", value.start))
    .field("length", value => scalarWork("number", value.length))
    .field("derived", value => sequenceWork("[Derivation]", value.derived, actual => work_Derivation.write(actual)))
    .finish());
  const work_Derivation_lowering: TirRecordVisitPlan<Derivation & { readonly kind: "lowering" }> = defineRecord<Derivation & { readonly kind: "lowering" }>("Derivation", "lowering", null, null, fields => fields
    .field("pass", value => scalarWork("PassName", value.pass))
    .finish());
  const work_Derivation_expansion: TirRecordVisitPlan<Derivation & { readonly kind: "expansion" }> = defineRecord<Derivation & { readonly kind: "expansion" }>("Derivation", "expansion", null, null, fields => fields
    .field("expansion", value => scalarWork("exp", value.expansion))
    .finish());
  const work_HirLexicalScope: TirRecordVisitPlan<HirLexicalScope> = defineRecord<HirLexicalScope>("HirLexicalScope", "HirLexicalScope", null, null, fields => fields
    .field("node", value => referenceWork("n", value.node))
    .field("parent", value => nullableWork(value.parent, actual => referenceWork("n", actual)))
    .field("attributes", value => sequenceWork("[HirAttribute]", value.attributes, actual => work_HirAttribute.write(actual)))
    .finish());
  const work_HirAttribute: TirRecordVisitPlan<HirAttribute> = defineRecord<HirAttribute>("HirAttribute", "HirAttribute", null, null, fields => fields
    .field("declaration", value => referenceWork("def", value.declaration))
    .field("occurrence", value => work_SourceNodeRef.write(value.occurrence))
    .field("arguments", value => sequenceWork("[SourceNodeRef]", value.arguments, actual => work_SourceNodeRef.write(actual)))
    .finish());
  const work_HirCallableEndpoint: TirRecordVisitPlan<HirCallableEndpoint> = defineRecord<HirCallableEndpoint>("HirCallableEndpoint", "HirCallableEndpoint", null, null, fields => fields
    .field("declaration", value => referenceWork("def", value.declaration))
    .field("role", value => scalarWork("EndpointRole", value.role))
    .field("signature", value => referenceWork("sig", value.signature))
    .field("body", value => nullableWork(value.body, actual => scalarWork("body", actual)))
    .finish());
  const work_ImportTarget_target_project: TirRecordVisitPlan<ImportTarget & { readonly target: "project" }> = defineRecord<ImportTarget & { readonly target: "project" }>("ImportTarget", "ImportTarget", null, null, fields => fields
    .field("target", value => scalarWork("'project", value.target))
    .field("module", value => scalarWork("mod", value.module))
    .finish());
  const work_ImportTarget_target_library: TirRecordVisitPlan<ImportTarget & { readonly target: "library" }> = defineRecord<ImportTarget & { readonly target: "library" }>("ImportTarget", "ImportTarget", null, null, fields => fields
    .field("target", value => scalarWork("'library", value.target))
    .field("module", value => work_LibraryModuleIdentity.write(value.module))
    .finish());
  const work_LibraryModuleIdentity: TirRecordVisitPlan<LibraryModuleIdentity> = defineRecord<LibraryModuleIdentity>("LibraryModuleIdentity", "LibraryModuleIdentity", null, null, fields => fields
    .field("providerId", value => scalarWork("string", value.providerId))
    .field("providerVersion", value => scalarWork("string", value.providerVersion))
    .field("packageName", value => nullableWork(value.packageName, actual => scalarWork("string", actual)))
    .field("moduleSpecifier", value => scalarWork("string", value.moduleSpecifier))
    .field("providerModuleId", value => scalarWork("string", value.providerModuleId))
    .finish());
  const work_MemberKey_text: TirRecordVisitPlan<MemberKey & { readonly kind: "text" }> = defineRecord<MemberKey & { readonly kind: "text" }>("MemberKey", "text", null, null, fields => fields
    .field("value", value => scalarWork("string", value.value))
    .finish());
  const work_MemberKey_number: TirRecordVisitPlan<MemberKey & { readonly kind: "number" }> = defineRecord<MemberKey & { readonly kind: "number" }>("MemberKey", "number", null, null, fields => fields
    .field("value", value => work_ExactRational.write(value.value))
    .finish());
  const work_MemberKey_symbol: TirRecordVisitPlan<MemberKey & { readonly kind: "symbol" }> = defineRecord<MemberKey & { readonly kind: "symbol" }>("MemberKey", "symbol", null, null, fields => fields
    .field("declaration", value => referenceWork("def", value.declaration))
    .finish());
  const work_MemberOrigin_declared: TirRecordVisitPlan<MemberOrigin & { readonly kind: "declared" }> = defineRecord<MemberOrigin & { readonly kind: "declared" }>("MemberOrigin", "declared", null, null, fields => fields
    .field("declaration", value => referenceWork("def", value.declaration))
    .finish());
  const work_MemberOrigin_class_prototype: TirRecordVisitPlan<MemberOrigin & { readonly kind: "class-prototype" }> = defineRecord<MemberOrigin & { readonly kind: "class-prototype" }>("MemberOrigin", "class-prototype", null, null, fields => fields
    .field("owner", value => referenceWork("def", value.owner))
    .finish());
  const sourceMemberOrigin = defineRecord<Extract<MemberOrigin, { readonly kind: "source-member" }>>("MemberOrigin", "source-member", null, null, fields => fields
    .field("occurrence", value => work_NodeRef.write(value.occurrence))
    .finish());
  const intrinsicOrigin = defineRecord<Extract<MemberOrigin, { readonly kind: "intrinsic" }>>("MemberOrigin", "intrinsic", null, null, fields => fields
    .field("symbol", value => scalarWork("IntrinsicMemberOrigin", value.symbol))
    .finish());
  const work_MemberOrigin_mapped: TirRecordVisitPlan<MemberOrigin & { readonly kind: "mapped" }> = defineRecord<MemberOrigin & { readonly kind: "mapped" }>("MemberOrigin", "mapped", null, null, fields => fields
    .field("owner", value => work_SourceNodeRef.write(value.owner))
    .field("key", value => work_MemberKey.write(value.key))
    .finish());
  const work_TypeComponent: TirRecordVisitPlan<TypeComponent> = defineRecord<TypeComponent>("TypeComponent", "TypeComponent", null, null, fields => fields
    .field("root", value => work_SourceNodeRef.write(value.root))
    .field("path", value => sequenceWork("[ComponentSelector]", value.path, actual => work_ComponentSelector.write(actual)))
    .finish());
  const work_ComponentSelector_class_value: TirRecordVisitPlan<ComponentSelector & { readonly kind: "class-value" }> = defineRecord<ComponentSelector & { readonly kind: "class-value" }>("ComponentSelector", "class-value", null, null, fields => fields
    .finish());
  const work_ComponentSelector_construction_argument: TirRecordVisitPlan<ComponentSelector & { readonly kind: "construction-argument" }> = defineRecord<ComponentSelector & { readonly kind: "construction-argument" }>("ComponentSelector", "construction-argument", null, null, fields => fields
    .field("definition", value => work_ConstructionDefinition.write(value.definition))
    .field("index", value => scalarWork("number", value.index))
    .finish());
  const work_ComponentSelector_optional_value: TirRecordVisitPlan<ComponentSelector & { readonly kind: "optional-value" }> = defineRecord<ComponentSelector & { readonly kind: "optional-value" }>("ComponentSelector", "optional-value", null, null, fields => fields
    .finish());
  const work_ComponentSelector_array_element: TirRecordVisitPlan<ComponentSelector & { readonly kind: "array-element" }> = defineRecord<ComponentSelector & { readonly kind: "array-element" }>("ComponentSelector", "array-element", null, null, fields => fields
    .finish());
  const work_ComponentSelector_tuple_element: TirRecordVisitPlan<ComponentSelector & { readonly kind: "tuple-element" }> = defineRecord<ComponentSelector & { readonly kind: "tuple-element" }>("ComponentSelector", "tuple-element", null, null, fields => fields
    .field("index", value => scalarWork("number", value.index))
    .finish());
  const work_ComponentSelector_union_member: TirRecordVisitPlan<ComponentSelector & { readonly kind: "union-member" | "argument-place" | "parameter-place" }> = defineRecord<ComponentSelector & { readonly kind: "union-member" | "argument-place" | "parameter-place" }>("ComponentSelector", "union-member", null, null, fields => fields
    .field("index", value => scalarWork("number", value.index))
    .finish());
  const work_ComponentSelector_argument_place: TirRecordVisitPlan<ComponentSelector & { readonly kind: "union-member" | "argument-place" | "parameter-place" }> = defineRecord<ComponentSelector & { readonly kind: "union-member" | "argument-place" | "parameter-place" }>("ComponentSelector", "argument-place", null, null, fields => fields
    .field("index", value => scalarWork("number", value.index))
    .finish());
  const work_ComponentSelector_parameter_place: TirRecordVisitPlan<ComponentSelector & { readonly kind: "union-member" | "argument-place" | "parameter-place" }> = defineRecord<ComponentSelector & { readonly kind: "union-member" | "argument-place" | "parameter-place" }>("ComponentSelector", "parameter-place", null, null, fields => fields
    .field("index", value => scalarWork("number", value.index))
    .finish());
  const work_ComponentSelector_intersection_member: TirRecordVisitPlan<ComponentSelector & { readonly kind: "intersection-member" }> = defineRecord<ComponentSelector & { readonly kind: "intersection-member" }>("ComponentSelector", "intersection-member", null, null, fields => fields
    .field("index", value => scalarWork("number", value.index))
    .finish());
  const work_ComponentSelector_intersection_result: TirRecordVisitPlan<ComponentSelector & { readonly kind: "intersection-result" }> = defineRecord<ComponentSelector & { readonly kind: "intersection-result" }>("ComponentSelector", "intersection-result", null, null, fields => fields
    .finish());
  const work_ComponentSelector_argument_tail: TirRecordVisitPlan<ComponentSelector & { readonly kind: "argument-tail" | "parameter-tail" }> = defineRecord<ComponentSelector & { readonly kind: "argument-tail" | "parameter-tail" }>("ComponentSelector", "argument-tail", null, null, fields => fields
    .field("start", value => scalarWork("number", value.start))
    .finish());
  const work_ComponentSelector_parameter_tail: TirRecordVisitPlan<ComponentSelector & { readonly kind: "argument-tail" | "parameter-tail" }> = defineRecord<ComponentSelector & { readonly kind: "argument-tail" | "parameter-tail" }>("ComponentSelector", "parameter-tail", null, null, fields => fields
    .field("start", value => scalarWork("number", value.start))
    .finish());
  const work_ComponentSelector_member: TirRecordVisitPlan<ComponentSelector & { readonly kind: "member" }> = defineRecord<ComponentSelector & { readonly kind: "member" }>("ComponentSelector", "member", null, null, fields => fields
    .field("origin", value => work_MemberOrigin.write(value.origin))
    .finish());
  const work_ComponentSelector_index_key: TirRecordVisitPlan<ComponentSelector & { readonly kind: "index-key" | "index-value" }> = defineRecord<ComponentSelector & { readonly kind: "index-key" | "index-value" }>("ComponentSelector", "index-key", null, null, fields => fields
    .field("origin", value => work_SourceNodeRef.write(value.origin))
    .field("key", value => referenceWork("t", value.key))
    .finish());
  const work_ComponentSelector_index_value: TirRecordVisitPlan<ComponentSelector & { readonly kind: "index-key" | "index-value" }> = defineRecord<ComponentSelector & { readonly kind: "index-key" | "index-value" }>("ComponentSelector", "index-value", null, null, fields => fields
    .field("origin", value => work_SourceNodeRef.write(value.origin))
    .field("key", value => referenceWork("t", value.key))
    .finish());
  const work_ComponentSelector_projection_source: TirRecordVisitPlan<ComponentSelector & { readonly kind: "projection-source" }> = defineRecord<ComponentSelector & { readonly kind: "projection-source" }>("ComponentSelector", "projection-source", null, null, fields => fields
    .finish());
  const work_ComponentSelector_parameter: TirRecordVisitPlan<ComponentSelector & { readonly kind: "parameter" }> = defineRecord<ComponentSelector & { readonly kind: "parameter" }>("ComponentSelector", "parameter", null, null, fields => fields
    .field("signature", value => referenceWork("sig", value.signature))
    .field("index", value => scalarWork("number", value.index))
    .finish());
  const work_ComponentSelector_receiver: TirRecordVisitPlan<ComponentSelector & { readonly kind: "receiver" }> = defineRecord<ComponentSelector & { readonly kind: "receiver" }>("ComponentSelector", "receiver", null, null, fields => fields
    .field("signature", value => referenceWork("sig", value.signature))
    .finish());
  const work_ComponentSelector_signature_tail: TirRecordVisitPlan<ComponentSelector & { readonly kind: "signature-tail" }> = defineRecord<ComponentSelector & { readonly kind: "signature-tail" }>("ComponentSelector", "signature-tail", null, null, fields => fields
    .field("signature", value => referenceWork("sig", value.signature))
    .field("start", value => scalarWork("number", value.start))
    .field("readonly", value => scalarWork("boolean", value.readonly))
    .finish());
  const work_ComponentSelector_tuple_slice: TirRecordVisitPlan<ComponentSelector & { readonly kind: "tuple-slice" }> = defineRecord<ComponentSelector & { readonly kind: "tuple-slice" }>("ComponentSelector", "tuple-slice", null, null, fields => fields
    .field("start", value => scalarWork("number", value.start))
    .field("endCount", value => scalarWork("number", value.endCount))
    .field("readonly", value => scalarWork("boolean", value.readonly))
    .finish());
  const work_ComponentSelector_result: TirRecordVisitPlan<ComponentSelector & { readonly kind: "result" }> = defineRecord<ComponentSelector & { readonly kind: "result" }>("ComponentSelector", "result", null, null, fields => fields
    .field("signature", value => referenceWork("sig", value.signature))
    .finish());
  const work_ComponentSelector_type_argument: TirRecordVisitPlan<ComponentSelector & { readonly kind: "type-argument" }> = defineRecord<ComponentSelector & { readonly kind: "type-argument" }>("ComponentSelector", "type-argument", null, null, fields => fields
    .field("declaration", value => referenceWork("def", value.declaration))
    .field("index", value => scalarWork("number", value.index))
    .finish());
  const work_ComponentSelector_sum_arm: TirRecordVisitPlan<ComponentSelector & { readonly kind: "sum-arm" }> = defineRecord<ComponentSelector & { readonly kind: "sum-arm" }>("ComponentSelector", "sum-arm", null, null, fields => fields
    .field("family", value => work_SumFamily.write(value.family))
    .field("index", value => scalarWork("number", value.index))
    .finish());
  const work_ComponentSelector_awaited: TirRecordVisitPlan<ComponentSelector & { readonly kind: "awaited" }> = defineRecord<ComponentSelector & { readonly kind: "awaited" }>("ComponentSelector", "awaited", null, null, fields => fields
    .finish());
  const work_ConstructionDefinition: TirRecordVisitPlan<ConstructionDefinition> = defineRecord<ConstructionDefinition>("ConstructionDefinition", "ConstructionDefinition", null, null, fields => fields
    .field("occurrence", value => work_NodeRef.write(value.occurrence))
    .field("captures", value => sequenceWork("[LocalRef]", value.captures, actual => work_LocalRef.write(actual)))
    .finish());
  const work_SumFamily: TirRecordVisitPlan<SumFamily> = defineRecord<SumFamily>("SumFamily", "SumFamily", null, null, fields => fields
    .field("origin", value => scalarWork("SumOrigin", value.origin))
    .field("component", value => work_TypeComponent.write(value.component))
    .field("parameters", value => sequenceWork("[def]", value.parameters, actual => referenceWork("def", actual)))
    .field("roles", value => sequenceWork("[SumArmRole]", value.roles, actual => work_SumArmRole.write(actual)))
    .finish());
  const work_SumArmRole: TirRecordVisitPlan<SumArmRole> = defineRecord<SumArmRole>("SumArmRole", "SumArmRole", null, null, fields => fields
    .field("authoredIndex", value => scalarWork("number", value.authoredIndex))
    .field("component", value => work_SourceNodeRef.write(value.component))
    .field("member", value => referenceWork("t", value.member))
    .finish());
  const work_TypeEvidence: TirRecordVisitPlan<TypeEvidence> = defineRecord<TypeEvidence>("TypeEvidence", "TypeEvidence", null, value => ({ kind: "evidence", value }), fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("component", value => work_SourceNodeRef.write(value.component))
    .field("category", value => work_CategoryEvidence.write(value.category))
    .field("numeric", value => nullableWork(value.numeric, actual => work_NumericEvidence.write(actual)))
    .field("sum", value => nullableWork(value.sum, actual => work_SumEvidence.write(actual)))
    .field("nominal", value => nullableWork(value.nominal, actual => referenceWork("def", actual)))
    .field("pointer", value => nullableWork(value.pointer, actual => work_PointerEvidence.write(actual)))
    .finish());
  const work_CategoryEvidence_known: TirRecordVisitPlan<CategoryEvidence & { readonly kind: "known" }> = defineRecord<CategoryEvidence & { readonly kind: "known" }>("CategoryEvidence", "known", null, null, fields => fields
    .field("category", value => scalarWork("SourceCategory", value.category))
    .finish());
  const work_CategoryEvidence_parameter: TirRecordVisitPlan<CategoryEvidence & { readonly kind: "parameter" }> = defineRecord<CategoryEvidence & { readonly kind: "parameter" }>("CategoryEvidence", "parameter", null, null, fields => fields
    .field("declaration", value => referenceWork("def", value.declaration))
    .finish());
  const work_CategoryEvidence_choice: TirRecordVisitPlan<CategoryEvidence & { readonly kind: "choice" }> = defineRecord<CategoryEvidence & { readonly kind: "choice" }>("CategoryEvidence", "choice", null, null, fields => fields
    .field("alternatives", value => sequenceWork("[CategoryEvidence]", value.alternatives, actual => work_CategoryEvidence.write(actual)))
    .finish());
  const work_CategoryEvidence_dynamic: TirRecordVisitPlan<CategoryEvidence & { readonly kind: "dynamic" }> = defineRecord<CategoryEvidence & { readonly kind: "dynamic" }>("CategoryEvidence", "dynamic", null, null, fields => fields
    .finish());
  const work_NumericEvidence: TirRecordVisitPlan<NumericEvidence> = defineRecord<NumericEvidence>("NumericEvidence", "NumericEvidence", null, null, fields => fields
    .field("producer", value => work_NodeRef.write(value.producer))
    .field("kind", value => scalarWork("NumericEvidenceKind", value.kind))
    .field("category", value => work_CategoryEvidence.write(value.category))
    .field("authored", value => nullableWork(value.authored, actual => work_LiteralValue.write(actual)))
    .finish());
  const work_SumEvidence: TirRecordVisitPlan<SumEvidence> = defineRecord<SumEvidence>("SumEvidence", "SumEvidence", null, null, fields => fields
    .field("kind", value => scalarWork("SumOrigin", value.kind))
    .field("component", value => work_SourceNodeRef.write(value.component))
    .field("bindings", value => work_BindingVector.write(value.bindings))
    .field("arms", value => sequenceWork("[SumArmRole]", value.arms, actual => work_SumArmRole.write(actual)))
    .finish());
  const work_PointerEvidence_raw_address: TirRecordVisitPlan<PointerEvidence & { readonly kind: "raw-address" }> = defineRecord<PointerEvidence & { readonly kind: "raw-address" }>("PointerEvidence", "raw-address", null, null, fields => fields
    .finish());
  const work_PointerEvidence_typed_location: TirRecordVisitPlan<PointerEvidence & { readonly kind: "typed-location" }> = defineRecord<PointerEvidence & { readonly kind: "typed-location" }>("PointerEvidence", "typed-location", null, null, fields => fields
    .field("pointee", value => referenceWork("t", value.pointee))
    .field("mutability", value => scalarWork("Mutability", value.mutability))
    .finish());
  const work_PointerEvidence_native_pointer: TirRecordVisitPlan<PointerEvidence & { readonly kind: "native-pointer" }> = defineRecord<PointerEvidence & { readonly kind: "native-pointer" }>("PointerEvidence", "native-pointer", null, null, fields => fields
    .field("declaration", value => referenceWork("def", value.declaration))
    .finish());
  const work_PointerEvidence_function_pointer: TirRecordVisitPlan<PointerEvidence & { readonly kind: "function-pointer" }> = defineRecord<PointerEvidence & { readonly kind: "function-pointer" }>("PointerEvidence", "function-pointer", null, null, fields => fields
    .field("declaration", value => referenceWork("def", value.declaration))
    .field("parameters", value => sequenceWork("[t]", value.parameters, actual => referenceWork("t", actual)))
    .field("result", value => referenceWork("t", value.result))
    .field("abi", value => sequenceWork("[string]", value.abi, actual => scalarWork("string", actual)))
    .finish());
  const work_LiteralValue_number: TirRecordVisitPlan<LiteralValue & { readonly kind: "number" }> = defineRecord<LiteralValue & { readonly kind: "number" }>("LiteralValue", "number", null, null, fields => fields
    .field("token", value => scalarWork("string", value.token))
    .field("value", value => work_ExactRational.write(value.value))
    .finish());
  const work_LiteralValue_bigint: TirRecordVisitPlan<LiteralValue & { readonly kind: "bigint" }> = defineRecord<LiteralValue & { readonly kind: "bigint" }>("LiteralValue", "bigint", null, null, fields => fields
    .field("token", value => scalarWork("string", value.token))
    .field("value", value => scalarWork("bigint", value.value))
    .finish());
  const work_LiteralValue_string: TirRecordVisitPlan<LiteralValue & { readonly kind: "string" }> = defineRecord<LiteralValue & { readonly kind: "string" }>("LiteralValue", "string", null, null, fields => fields
    .field("value", value => scalarWork("string", value.value))
    .finish());
  const work_LiteralValue_boolean: TirRecordVisitPlan<LiteralValue & { readonly kind: "boolean" }> = defineRecord<LiteralValue & { readonly kind: "boolean" }>("LiteralValue", "boolean", null, null, fields => fields
    .field("value", value => scalarWork("boolean", value.value))
    .finish());
  const work_LiteralValue_absence: TirRecordVisitPlan<LiteralValue & { readonly kind: "absence" }> = defineRecord<LiteralValue & { readonly kind: "absence" }>("LiteralValue", "absence", null, null, fields => fields
    .finish());
  const work_LiteralValue_unique_symbol: TirRecordVisitPlan<LiteralValue & { readonly kind: "unique-symbol" }> = defineRecord<LiteralValue & { readonly kind: "unique-symbol" }>("LiteralValue", "unique-symbol", null, null, fields => fields
    .field("declaration", value => referenceWork("def", value.declaration))
    .finish());
  const work_Diagnostic: TirRecordVisitPlan<Diagnostic> = defineRecord<Diagnostic>("Diagnostic", "Diagnostic", null, null, fields => fields
    .field("code", value => work_DiagnosticCode.write(value.code))
    .field("severity", value => scalarWork("Severity", value.severity))
    .field("site", value => work_DiagnosticSite.write(value.site))
    .field("source", value => nullableWork(value.source, actual => scalarWork("string", actual)))
    .field("evidence", value => sequenceWork("[string]", value.evidence, actual => scalarWork("string", actual)))
    .field("message", value => scalarWork("string", value.message))
    .field("arguments", value => sequenceWork("[MessageArgument]", value.arguments, actual => work_MessageArgument.write(actual)))
    .field("related", value => sequenceWork("[RelatedDiagnostic]", value.related, actual => work_RelatedDiagnostic.write(actual)))
    .field("fix", value => nullableWork(value.fix, actual => work_DiagnosticFix.write(actual)))
    .finish());
  const work_DiagnosticCode_host: TirRecordVisitPlan<DiagnosticCode & { readonly kind: "host" }> = defineRecord<DiagnosticCode & { readonly kind: "host" }>("DiagnosticCode", "host", null, null, fields => fields
    .field("name", value => scalarWork("HostDiagnosticCode", value.name))
    .field("rendered", value => scalarWork("string", value.rendered))
    .finish());
  const work_DiagnosticCode_checker: TirRecordVisitPlan<DiagnosticCode & { readonly kind: "checker" }> = defineRecord<DiagnosticCode & { readonly kind: "checker" }>("DiagnosticCode", "checker", null, null, fields => fields
    .field("number", value => scalarWork("number", value.number))
    .field("rendered", value => scalarWork("string", value.rendered))
    .finish());
  const work_DiagnosticCode_extension: TirRecordVisitPlan<DiagnosticCode & { readonly kind: "extension" }> = defineRecord<DiagnosticCode & { readonly kind: "extension" }>("DiagnosticCode", "extension", null, null, fields => fields
    .field("number", value => scalarWork("number", value.number))
    .field("extensionCode", value => scalarWork("string", value.extensionCode))
    .field("rendered", value => scalarWork("string", value.rendered))
    .finish());
  const work_DiagnosticSite_source: TirRecordVisitPlan<DiagnosticSite & { readonly kind: "source" }> = defineRecord<DiagnosticSite & { readonly kind: "source" }>("DiagnosticSite", "source", null, null, fields => fields
    .field("origin", value => work_Origin.write(value.origin))
    .finish());
  const work_DiagnosticSite_file: TirRecordVisitPlan<DiagnosticSite & { readonly kind: "file" }> = defineRecord<DiagnosticSite & { readonly kind: "file" }>("DiagnosticSite", "file", null, null, fields => fields
    .field("path", value => scalarWork("string", value.path))
    .finish());
  const work_DiagnosticSite_none: TirRecordVisitPlan<DiagnosticSite & { readonly kind: "none" }> = defineRecord<DiagnosticSite & { readonly kind: "none" }>("DiagnosticSite", "none", null, null, fields => fields
    .finish());
  const work_MessageArgument_text: TirRecordVisitPlan<MessageArgument & { readonly kind: "text" }> = defineRecord<MessageArgument & { readonly kind: "text" }>("MessageArgument", "text", null, null, fields => fields
    .field("value", value => scalarWork("string", value.value))
    .finish());
  const work_MessageArgument_integer: TirRecordVisitPlan<MessageArgument & { readonly kind: "integer" }> = defineRecord<MessageArgument & { readonly kind: "integer" }>("MessageArgument", "integer", null, null, fields => fields
    .field("value", value => scalarWork("bigint", value.value))
    .finish());
  const work_MessageArgument_number: TirRecordVisitPlan<MessageArgument & { readonly kind: "number" }> = defineRecord<MessageArgument & { readonly kind: "number" }>("MessageArgument", "number", null, null, fields => fields
    .field("value", value => scalarWork("number", value.value))
    .finish());
  const work_MessageArgument_origin: TirRecordVisitPlan<MessageArgument & { readonly kind: "origin" }> = defineRecord<MessageArgument & { readonly kind: "origin" }>("MessageArgument", "origin", null, null, fields => fields
    .field("value", value => work_Origin.write(value.value))
    .finish());
  const work_RelatedDiagnostic: TirRecordVisitPlan<RelatedDiagnostic> = defineRecord<RelatedDiagnostic>("RelatedDiagnostic", "RelatedDiagnostic", null, null, fields => fields
    .field("site", value => work_DiagnosticSite.write(value.site))
    .field("code", value => work_DiagnosticCode.write(value.code))
    .field("message", value => scalarWork("string", value.message))
    .finish());
  const work_DiagnosticFix: TirRecordVisitPlan<DiagnosticFix> = defineRecord<DiagnosticFix>("DiagnosticFix", "DiagnosticFix", null, null, fields => fields
    .field("description", value => scalarWork("string", value.description))
    .field("edits", value => sequenceWork("[TextEdit]", value.edits, actual => work_TextEdit.write(actual)))
    .finish());
  const work_TextEdit: TirRecordVisitPlan<TextEdit> = defineRecord<TextEdit>("TextEdit", "TextEdit", null, null, fields => fields
    .field("origin", value => work_Origin.write(value.origin))
    .field("replacement", value => scalarWork("string", value.replacement))
    .finish());
  const work_ModifierList: TirRecordVisitPlan<ModifierList<TypedPhase>> = defineRecord<ModifierList<TypedPhase>>("ModifierList", "ModifierList", null, null, fields => fields
    .field("loc", value => work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$ModifierLike]", value.nodes, actual => syntaxReference("$ModifierLike", actual)))
    .finish());
  const work_TextRange: TirRecordVisitPlan<TextRange> = defineRecord<TextRange>("TextRange", "TextRange", null, null, fields => fields
    .field("pos", value => scalarWork("number", value.pos))
    .field("end", value => scalarWork("number", value.end))
    .finish());
  const work_CommentDirective: TirRecordVisitPlan<CommentDirective> = defineRecord<CommentDirective>("CommentDirective", "CommentDirective", null, null, fields => fields
    .field("loc", value => work_TextRange.write(value.loc))
    .field("kind", value => scalarWork("CommentDirectiveKind", value.kind))
    .finish());
  const work_CommentRange: TirRecordVisitPlan<CommentRange> = defineRecord<CommentRange>("CommentRange", "CommentRange", null, null, fields => fields
    .field("pos", value => scalarWork("number", value.pos))
    .field("end", value => scalarWork("number", value.end))
    .field("kind", value => scalarWork("CommentKind", value.kind))
    .field("hasTrailingNewLine", value => scalarWork("boolean", value.hasTrailingNewLine))
    .finish());
  const work_PragmaArgument: TirRecordVisitPlan<PragmaArgument> = defineRecord<PragmaArgument>("PragmaArgument", "PragmaArgument", null, null, fields => fields
    .field("pos", value => scalarWork("number", value.pos))
    .field("end", value => scalarWork("number", value.end))
    .field("name", value => scalarWork("string", value.name))
    .field("value", value => scalarWork("string", value.value))
    .finish());
  const work_Pragma: TirRecordVisitPlan<Pragma> = defineRecord<Pragma>("Pragma", "Pragma", null, null, fields => fields
    .field("pos", value => scalarWork("number", value.pos))
    .field("end", value => scalarWork("number", value.end))
    .field("kind", value => scalarWork("CommentKind", value.kind))
    .field("hasTrailingNewLine", value => scalarWork("boolean", value.hasTrailingNewLine))
    .field("name", value => scalarWork("string", value.name))
    .field("args", value => work_PragmaArguments.write(value.args))
    .finish());
  const work_PragmaArguments = pragmaArguments(value => work_PragmaArgument.write(value));
  const work_CheckJsDirective: TirRecordVisitPlan<CheckJsDirective> = defineRecord<CheckJsDirective>("CheckJsDirective", "CheckJsDirective", null, null, fields => fields
    .field("enabled", value => scalarWork("boolean", value.enabled))
    .field("range", value => work_CommentRange.write(value.range))
    .finish());
  const work_DeclarationTarget: TirRecordVisitPlan<DeclarationTarget> = unionRecord<DeclarationTarget>((value: DeclarationTarget): TirTypedRecordWork => {
    switch (value.kind) {
      case "local": return work_DeclarationTarget_local.write(value);
      case "definition": return work_DeclarationTarget_definition.write(value);
    }
  });
  const work_ArtifactBindings: TirRecordVisitPlan<ArtifactBindings> = unionRecord<ArtifactBindings>((value: ArtifactBindings): TirTypedRecordWork => {
    switch (value.kind) {
      case "parametric": return work_ArtifactBindings_parametric.write(value);
      case "instantiated": return work_ArtifactBindings_instantiated.write(value);
    }
  });
  const work_TypeBinding: TirRecordVisitPlan<TypeBinding> = unionRecord<TypeBinding>((value: TypeBinding): TirTypedRecordWork => {
    switch (value.kind) {
      case "bound": return work_TypeBinding_bound.write(value);
      case "rigid": return work_TypeBinding_rigid.write(value);
    }
  });
  const work_SelfBinding: TirRecordVisitPlan<SelfBinding> = unionRecord<SelfBinding>((value: SelfBinding): TirTypedRecordWork => {
    switch (value.kind) {
      case "bound": return work_SelfBinding_bound.write(value);
      case "rigid": return work_SelfBinding_rigid.write(value);
    }
  });
  const work_SourceNodeRef: TirRecordVisitPlan<SourceNodeRef> = unionRecord<SourceNodeRef>((value: SourceNodeRef): TirTypedRecordWork => {
    switch (value.kind) {
      case "body": return work_SourceNodeRef_body.write(value);
      case "item": return work_SourceNodeRef_item.write(value);
    }
  });
  const work_Derivation: TirRecordVisitPlan<Derivation> = unionRecord<Derivation>((value: Derivation): TirTypedRecordWork => {
    switch (value.kind) {
      case "lowering": return work_Derivation_lowering.write(value);
      case "expansion": return work_Derivation_expansion.write(value);
    }
  });
  const work_ImportTarget: TirRecordVisitPlan<ImportTarget> = unionRecord<ImportTarget>((value: ImportTarget): TirTypedRecordWork => {
    switch (value.target) {
      case "project": return work_ImportTarget_target_project.write(value);
      case "library": return work_ImportTarget_target_library.write(value);
    }
  });
  const work_MemberKey: TirRecordVisitPlan<MemberKey> = unionRecord<MemberKey>((value: MemberKey): TirTypedRecordWork => {
    switch (value.kind) {
      case "text": return work_MemberKey_text.write(value);
      case "number": return work_MemberKey_number.write(value);
      case "symbol": return work_MemberKey_symbol.write(value);
    }
  });
  const work_MemberOrigin: TirRecordVisitPlan<MemberOrigin> = unionRecord<MemberOrigin>((value: MemberOrigin): TirTypedRecordWork => {
    switch (value.kind) {
      case "declared": return work_MemberOrigin_declared.write(value);
      case "class-prototype": return work_MemberOrigin_class_prototype.write(value);
      case "intrinsic": return intrinsicOrigin.write(value);
      case "source-member": return sourceMemberOrigin.write(value);
      case "mapped": return work_MemberOrigin_mapped.write(value);
    }
  });
  const work_ComponentSelector: TirRecordVisitPlan<ComponentSelector> = unionRecord<ComponentSelector>((value: ComponentSelector): TirTypedRecordWork => {
    switch (value.kind) {
      case "class-value": return work_ComponentSelector_class_value.write(value);
      case "construction-argument": return work_ComponentSelector_construction_argument.write(value);
      case "optional-value": return work_ComponentSelector_optional_value.write(value);
      case "array-element": return work_ComponentSelector_array_element.write(value);
      case "tuple-element": return work_ComponentSelector_tuple_element.write(value);
      case "union-member": return work_ComponentSelector_union_member.write(value);
      case "argument-place": return work_ComponentSelector_argument_place.write(value);
      case "parameter-place": return work_ComponentSelector_parameter_place.write(value);
      case "intersection-member": return work_ComponentSelector_intersection_member.write(value);
      case "intersection-result": return work_ComponentSelector_intersection_result.write(value);
      case "argument-tail": return work_ComponentSelector_argument_tail.write(value);
      case "parameter-tail": return work_ComponentSelector_parameter_tail.write(value);
      case "member": return work_ComponentSelector_member.write(value);
      case "index-key": return work_ComponentSelector_index_key.write(value);
      case "index-value": return work_ComponentSelector_index_value.write(value);
      case "projection-source": return work_ComponentSelector_projection_source.write(value);
      case "parameter": return work_ComponentSelector_parameter.write(value);
      case "receiver": return work_ComponentSelector_receiver.write(value);
      case "signature-tail": return work_ComponentSelector_signature_tail.write(value);
      case "tuple-slice": return work_ComponentSelector_tuple_slice.write(value);
      case "result": return work_ComponentSelector_result.write(value);
      case "type-argument": return work_ComponentSelector_type_argument.write(value);
      case "sum-arm": return work_ComponentSelector_sum_arm.write(value);
      case "awaited": return work_ComponentSelector_awaited.write(value);
    }
  });
  const work_CategoryEvidence: TirRecordVisitPlan<CategoryEvidence> = unionRecord<CategoryEvidence>((value: CategoryEvidence): TirTypedRecordWork => {
    switch (value.kind) {
      case "known": return work_CategoryEvidence_known.write(value);
      case "parameter": return work_CategoryEvidence_parameter.write(value);
      case "choice": return work_CategoryEvidence_choice.write(value);
      case "dynamic": return work_CategoryEvidence_dynamic.write(value);
    }
  });
  const work_PointerEvidence: TirRecordVisitPlan<PointerEvidence> = unionRecord<PointerEvidence>((value: PointerEvidence): TirTypedRecordWork => {
    switch (value.kind) {
      case "raw-address": return work_PointerEvidence_raw_address.write(value);
      case "typed-location": return work_PointerEvidence_typed_location.write(value);
      case "native-pointer": return work_PointerEvidence_native_pointer.write(value);
      case "function-pointer": return work_PointerEvidence_function_pointer.write(value);
    }
  });
  const work_LiteralValue: TirRecordVisitPlan<LiteralValue> = unionRecord<LiteralValue>((value: LiteralValue): TirTypedRecordWork => {
    switch (value.kind) {
      case "number": return work_LiteralValue_number.write(value);
      case "bigint": return work_LiteralValue_bigint.write(value);
      case "string": return work_LiteralValue_string.write(value);
      case "boolean": return work_LiteralValue_boolean.write(value);
      case "absence": return work_LiteralValue_absence.write(value);
      case "unique-symbol": return work_LiteralValue_unique_symbol.write(value);
    }
  });
  const work_DiagnosticCode: TirRecordVisitPlan<DiagnosticCode> = unionRecord<DiagnosticCode>((value: DiagnosticCode): TirTypedRecordWork => {
    switch (value.kind) {
      case "host": return work_DiagnosticCode_host.write(value);
      case "checker": return work_DiagnosticCode_checker.write(value);
      case "extension": return work_DiagnosticCode_extension.write(value);
    }
  });
  const work_DiagnosticSite: TirRecordVisitPlan<DiagnosticSite> = unionRecord<DiagnosticSite>((value: DiagnosticSite): TirTypedRecordWork => {
    switch (value.kind) {
      case "source": return work_DiagnosticSite_source.write(value);
      case "file": return work_DiagnosticSite_file.write(value);
      case "none": return work_DiagnosticSite_none.write(value);
    }
  });
  const work_MessageArgument: TirRecordVisitPlan<MessageArgument> = unionRecord<MessageArgument>((value: MessageArgument): TirTypedRecordWork => {
    switch (value.kind) {
      case "text": return work_MessageArgument_text.write(value);
      case "integer": return work_MessageArgument_integer.write(value);
      case "number": return work_MessageArgument_number.write(value);
      case "origin": return work_MessageArgument_origin.write(value);
    }
  });
  return { work_DeclarationTarget_local, work_DeclarationTarget_definition, work_ArtifactBindings_parametric, work_ArtifactBindings_instantiated, work_BindingVector, work_TypeBinding_bound, work_TypeBinding_rigid, work_SelfBinding_bound, work_SelfBinding_rigid, work_TypeParameter, work_BodyInstance, work_ExactRational, work_NodeRef, work_ItemNodeRef, work_SourceNodeRef_body, work_SourceNodeRef_item, work_LocalRef, work_Origin, work_Derivation_lowering, work_Derivation_expansion, work_HirLexicalScope, work_HirAttribute, work_HirCallableEndpoint, work_ImportTarget_target_project, work_ImportTarget_target_library, work_LibraryModuleIdentity, work_MemberKey_text, work_MemberKey_number, work_MemberKey_symbol, work_MemberOrigin_declared, work_MemberOrigin_class_prototype, work_MemberOrigin_mapped, work_TypeComponent, work_ComponentSelector_class_value, work_ComponentSelector_construction_argument, work_ComponentSelector_optional_value, work_ComponentSelector_array_element, work_ComponentSelector_tuple_element, work_ComponentSelector_union_member, work_ComponentSelector_argument_place, work_ComponentSelector_parameter_place, work_ComponentSelector_intersection_member, work_ComponentSelector_intersection_result, work_ComponentSelector_argument_tail, work_ComponentSelector_parameter_tail, work_ComponentSelector_member, work_ComponentSelector_index_key, work_ComponentSelector_index_value, work_ComponentSelector_projection_source, work_ComponentSelector_parameter, work_ComponentSelector_receiver, work_ComponentSelector_signature_tail, work_ComponentSelector_tuple_slice, work_ComponentSelector_result, work_ComponentSelector_type_argument, work_ComponentSelector_sum_arm, work_ComponentSelector_awaited, work_ConstructionDefinition, work_SumFamily, work_SumArmRole, work_TypeEvidence, work_CategoryEvidence_known, work_CategoryEvidence_parameter, work_CategoryEvidence_choice, work_CategoryEvidence_dynamic, work_NumericEvidence, work_SumEvidence, work_PointerEvidence_raw_address, work_PointerEvidence_typed_location, work_PointerEvidence_native_pointer, work_PointerEvidence_function_pointer, work_LiteralValue_number, work_LiteralValue_bigint, work_LiteralValue_string, work_LiteralValue_boolean, work_LiteralValue_absence, work_LiteralValue_unique_symbol, work_Diagnostic, work_DiagnosticCode_host, work_DiagnosticCode_checker, work_DiagnosticCode_extension, work_DiagnosticSite_source, work_DiagnosticSite_file, work_DiagnosticSite_none, work_MessageArgument_text, work_MessageArgument_integer, work_MessageArgument_number, work_MessageArgument_origin, work_RelatedDiagnostic, work_DiagnosticFix, work_TextEdit, work_ModifierList, work_TextRange, work_CommentDirective, work_CommentRange, work_PragmaArgument, work_Pragma, work_PragmaArguments, work_CheckJsDirective, work_DeclarationTarget, work_ArtifactBindings, work_TypeBinding, work_SelfBinding, work_SourceNodeRef, work_Derivation, work_ImportTarget, work_MemberKey, work_MemberOrigin, work_ComponentSelector, work_CategoryEvidence, work_PointerEvidence, work_LiteralValue, work_DiagnosticCode, work_DiagnosticSite, work_MessageArgument };
};
