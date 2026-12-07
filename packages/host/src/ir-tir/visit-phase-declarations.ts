import { unionRecord } from "./visit-layouts.js";
import type { TirRecordVisitPlan } from "./visit-layouts.js";
import type { TypedClassField } from "./contract.js";
import type {
  ConversionDecision, MemberSelection, TirDemand, TirProtocol, TypedAlias, TypedBinding, TypedBindingElement, TypedBindingPattern, TypedBodyTemplate, TypedCallable, TypedClass, TypedClassValue, TypedClosure, TypedEnum, TypedExport, TypedExportAssignment, TypedExportBinding, TypedNamespaceExport, TypedHeritage, TypedImport, TypedImportBinding, TypedIndexDeclaration, TypedInterface, TypedModuleReference, TypedNamespace, TypedParameter, TypedPhase, TypedPredicate, TypedSourceFile, TypedStaticBlock, TypedStorageDeclaration, TypedType, TypedTypeParameter, TypedVariableList
} from "./contract.js";
import type {
  BindingVector, TypeParameter
} from "../ir-types/contract.js";
import type {
  LocalRef, Origin, SourceNodeRef
} from "../ids/contract.js";
import type {
  ClassDeclaration, ClassElement, ClassExpression, DeclarationTarget, EnumDeclaration, EnumMember, ExpressionWithTypeArguments, HeritageClause, HirAttribute, HirCallableEndpoint, ImportTarget, InterfaceDeclaration, ModifierList, NodeList, TextRange, TypeAliasDeclaration, TypeElement, TypeParameterDeclaration
} from "../ir-hir/contract.js";
import type {
  ClosureDecision, DeferredDecision, RefinementDecision, RuleOutcome
} from "../ir-infer/contract.js";
import type { TirVisitKernel, TirTypedRecordWork } from "./visit-layouts.js";
import { scalarWork, referenceWork, syntaxReference, nullableWork, sequenceWork, withBindingOwner } from "./visit-layouts.js";

export interface PhaseDeclarationsTextReads {
  readonly work_BindingVector: TirRecordVisitPlan<BindingVector>;
  readonly work_ClosureDecision: TirRecordVisitPlan<ClosureDecision>;
  readonly work_DeferredDecision: TirRecordVisitPlan<DeferredDecision>;
  readonly work_ConversionDecision: TirRecordVisitPlan<ConversionDecision>;
  readonly work_MemberSelection: TirRecordVisitPlan<MemberSelection>;
  readonly work_DeclarationTarget: TirRecordVisitPlan<DeclarationTarget>;
  readonly work_HirAttribute: TirRecordVisitPlan<HirAttribute>;
  readonly work_HirCallableEndpoint: TirRecordVisitPlan<HirCallableEndpoint>;
  readonly work_ImportTarget: TirRecordVisitPlan<ImportTarget>;
  readonly work_L_ClassElement_: TirRecordVisitPlan<NodeList<ClassElement<TypedPhase>>>;
  readonly work_L_EnumMember_: TirRecordVisitPlan<NodeList<EnumMember<TypedPhase>>>;
  readonly work_L_ExpressionWithTypeArguments_: TirRecordVisitPlan<NodeList<ExpressionWithTypeArguments<TypedPhase>>>;
  readonly work_L_HeritageClause_: TirRecordVisitPlan<NodeList<HeritageClause<TypedPhase>>>;
  readonly work_L_TypeElement_: TirRecordVisitPlan<NodeList<TypeElement<TypedPhase>>>;
  readonly work_L_TypeParameterDeclaration_: TirRecordVisitPlan<NodeList<TypeParameterDeclaration<TypedPhase>>>;
  readonly work_LocalRef: TirRecordVisitPlan<LocalRef>;
  readonly work_ModifierList: TirRecordVisitPlan<ModifierList<TypedPhase>>;
  readonly work_SourceNodeRef: TirRecordVisitPlan<SourceNodeRef>;
  readonly work_O_TirProtocol_: TirRecordVisitPlan<RuleOutcome<TirProtocol>>;
  readonly work_Origin: TirRecordVisitPlan<Origin>;
  readonly work_RefinementDecision: TirRecordVisitPlan<RefinementDecision>;
  readonly work_TextRange: TirRecordVisitPlan<TextRange>;
  readonly work_TirDemand: TirRecordVisitPlan<TirDemand>;
  readonly work_TypeParameter: TirRecordVisitPlan<TypeParameter>;
}

export interface PhaseDeclarationsTextModel {
  readonly work_TypedBinding: TirRecordVisitPlan<TypedPhase["VariableDeclaration"]>;
  readonly work_TypedBindingElement: TirRecordVisitPlan<TypedBindingElement>;
  readonly work_TypedBindingPattern: TirRecordVisitPlan<TypedBindingPattern>;
  readonly work_TypedParameter: TirRecordVisitPlan<TypedParameter>;
  readonly work_TypedVariableList_ordinary: TirRecordVisitPlan<TypedVariableList & { readonly role: "ordinary" }>;
  readonly work_TypedVariableList_using: TirRecordVisitPlan<TypedVariableList & { readonly role: "using" }>;
  readonly work_TypedBodyTemplate: TirRecordVisitPlan<TypedBodyTemplate>;
  readonly work_TypedCallable: TirRecordVisitPlan<TypedCallable>;
  readonly work_TypedClosure: TirRecordVisitPlan<TypedClosure>;
  readonly work_TypedClass: TirRecordVisitPlan<TypedClass>;
  readonly work_TypedClassValue: TirRecordVisitPlan<TypedClassValue>;
  readonly work_TypedHeritage: TirRecordVisitPlan<TypedHeritage>;
  readonly work_TypedInterface: TirRecordVisitPlan<TypedInterface>;
  readonly work_TypedAlias: TirRecordVisitPlan<TypedAlias>;
  readonly work_TypedEnum: TirRecordVisitPlan<TypedEnum>;
  readonly work_TypedStorageDeclaration: TirRecordVisitPlan<TypedStorageDeclaration>;
  readonly work_TypedClassField: TirRecordVisitPlan<TypedClassField>;
  readonly work_TypedStaticBlock: TirRecordVisitPlan<TypedStaticBlock>;
  readonly work_TypedIndexDeclaration: TirRecordVisitPlan<TypedIndexDeclaration>;
  readonly work_TypedType: TirRecordVisitPlan<TypedType>;
  readonly work_TypedPredicate: TirRecordVisitPlan<TypedPredicate>;
  readonly work_TypedTypeParameter: TirRecordVisitPlan<TypedTypeParameter>;
  readonly work_TypedImport: TirRecordVisitPlan<TypedImport>;
  readonly work_TypedImportBinding: TirRecordVisitPlan<TypedImportBinding>;
  readonly work_TypedModuleReference: TirRecordVisitPlan<TypedModuleReference>;
  readonly work_TypedExport: TirRecordVisitPlan<TypedExport>;
  readonly work_TypedExportBinding: TirRecordVisitPlan<TypedExportBinding>;
  readonly work_TypedNamespaceExport: TirRecordVisitPlan<TypedNamespaceExport>;
  readonly work_TypedExportAssignment: TirRecordVisitPlan<TypedExportAssignment>;
  readonly work_TypedNamespace: TirRecordVisitPlan<TypedNamespace>;
  readonly work_TypedSourceFile: TirRecordVisitPlan<TypedSourceFile>;
  readonly work_ClassDeclaration: (value: ClassDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_ClassExpression: (value: ClassExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_HeritageClause: (value: HeritageClause<TypedPhase>) => TirTypedRecordWork;
  readonly work_InterfaceDeclaration: (value: InterfaceDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_TypeAliasDeclaration: (value: TypeAliasDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_EnumMember: (value: EnumMember<TypedPhase>) => TirTypedRecordWork;
  readonly work_EnumDeclaration: (value: EnumDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_TypedVariableList: TirRecordVisitPlan<TypedVariableList>;
}

export const createPhaseDeclarationsVisits = (kernel: TirVisitKernel, read: PhaseDeclarationsTextReads): PhaseDeclarationsTextModel => {
  const { defineRecord, defineSyntaxRecord } = kernel;
  const namedBinding = defineRecord<TypedBinding>("TypedBinding", "TypedBinding", null, null, fields => fields
    .field("declaration", value => read.work_DeclarationTarget.write(value.declaration))
    .field("storage", value => referenceWork("t", value.storage))
    .field("initializer", value => nullableWork(value.initializer, actual => scalarWork("body", actual)))
    .finish());
  const patternVariable = defineRecord<Extract<TypedPhase["VariableDeclaration"], { readonly role: "destructuring" }>>(
    "TypedPatternVariable", "TypedPatternVariable", null, null, fields => fields.finish());
  const work_TypedBinding = unionRecord<TypedPhase["VariableDeclaration"]>(value =>
    "role" in value ? patternVariable.write(value) : namedBinding.write(value));
  const bindingElement: TirRecordVisitPlan<TypedBindingElement & { readonly role: "binding" }> = defineRecord<TypedBindingElement & { readonly role: "binding" }>("TypedBindingElement", "TypedBindingElement", null, null, fields => fields
    .field("declaration", value => read.work_DeclarationTarget.write(value.declaration))
    .field("storage", value => referenceWork("t", value.storage))
    .field("initializer", value => nullableWork(value.initializer, actual => scalarWork("body", actual)))
    .field("role", value => scalarWork("'binding", value.role))
    .finish());
  type FieldBinding = Extract<TypedBindingElement, { readonly role: "field-binding" }>;
  const fieldElement = defineRecord<FieldBinding>("TypedBindingElement",
    "TypedBindingElement", null, null, fields => fields
      .field("declaration", value => read.work_DeclarationTarget.write(value.declaration))
      .field("storage", value => referenceWork("t", value.storage))
      .field("initializer", value => nullableWork(value.initializer, actual => scalarWork("body", actual)))
      .field("role", value => scalarWork("'field-binding", value.role))
      .field("field", value => read.work_MemberSelection.write(value.field))
      .field("present", value => nullableWork(value.present, actual => referenceWork("t", actual)))
      .finish());
  const emptyElement = <Role extends "hole" | "pattern">(role: Role) => defineRecord<{ readonly role: Role }>(
    "TypedBindingElement", "TypedBindingElement", null, null, fields => fields
      .field("role", value => scalarWork(`'${role}`, value.role))
      .finish());
  const holeElement = emptyElement("hole");
  const nestedElement = emptyElement("pattern");
  const work_TypedBindingElement: TirRecordVisitPlan<TypedBindingElement> = unionRecord<TypedBindingElement>((value: TypedBindingElement): TirTypedRecordWork => {
    switch (value.role) {
      case "binding": return bindingElement.write(value);
      case "field-binding": return fieldElement.write(value);
      case "hole": return holeElement.write(value);
      case "pattern": return nestedElement.write(value);
    }
  });
  const work_TypedBindingPattern: TirRecordVisitPlan<TypedBindingPattern> = defineRecord<TypedBindingPattern>("TypedBindingPattern", "TypedBindingPattern", null, null, fields => fields
    .field("storage", value => referenceWork("t", value.storage))
    .finish());
  const parameterRecord = (name: "TypedParameter" | "ParameterPropertyAtEntry" | "ParameterPropertyAfterBase") =>
    defineRecord<TypedParameter>(name, name, null, null, fields => fields
    .field("declaration", value => referenceWork("def", value.declaration))
    .field("local", value => nullableWork(value.local, actual => read.work_LocalRef.write(actual)))
    .field("storage", value => referenceWork("t", value.storage))
    .field("passing", value => nullableWork(value.passing, actual => scalarWork("PassingMode", actual)))
    .field("initializer", value => nullableWork(value.initializer, actual => scalarWork("body", actual)))
    .field("role", value => scalarWork("ParameterRole", value.role))
    .finish());
  const ordinaryParameter = parameterRecord("TypedParameter");
  const propertyAtEntry = parameterRecord("ParameterPropertyAtEntry");
  const propertyAfterBase = parameterRecord("ParameterPropertyAfterBase");
  const work_TypedParameter = unionRecord<TypedParameter>(value => {
    switch (value.receiverField) {
      case "entry": return propertyAtEntry.write(value);
      case "after-base": return propertyAfterBase.write(value);
      case undefined: return ordinaryParameter.write(value);
      default: throw new TypeError("ir-tir: a constructor property needs an actual initialization placement");
    }
  });
  const work_TypedVariableList_ordinary: TirRecordVisitPlan<TypedVariableList & { readonly role: "ordinary" }> = defineRecord<TypedVariableList & { readonly role: "ordinary" }>("TypedVariableList", "TypedVariableList", null, null, fields => fields
    .field("role", value => scalarWork("'ordinary", value.role))
    .finish());
  const work_TypedVariableList_using: TirRecordVisitPlan<TypedVariableList & { readonly role: "using" }> = defineRecord<TypedVariableList & { readonly role: "using" }>("TypedVariableList", "TypedVariableList", null, null, fields => fields
    .field("role", value => scalarWork("'using", value.role))
    .field("asynchronous", value => scalarWork("boolean", value.asynchronous))
    .field("protocols", value => sequenceWork("[O<TirProtocol>]", value.protocols, actual => read.work_O_TirProtocol_.write(actual)))
    .finish());
  const work_TypedBodyTemplate: TirRecordVisitPlan<TypedBodyTemplate> = defineRecord<TypedBodyTemplate>("TypedBodyTemplate", "TypedBodyTemplate", null, null, fields => fields
    .field("body", value => scalarWork("body", value.body))
    .field("lexicalBindings", value => read.work_BindingVector.write(value.lexicalBindings))
    .field("dependence", value => scalarWork("Dependence", value.dependence))
    .finish());
  const work_TypedCallable: TirRecordVisitPlan<TypedCallable> = defineRecord<TypedCallable>("TypedCallable", "TypedCallable", null, null, fields => fields
    .field("definition", value => referenceWork("def", value.definition))
    .field("parameters", value => sequenceWork("[TypeParameter]", value.parameters, actual => read.work_TypeParameter.write(actual)))
    .field("signatures", value => sequenceWork("[HirCallableEndpoint]", value.signatures, actual => read.work_HirCallableEndpoint.write(actual)))
    .field("template", value => nullableWork(value.template,
      actual => withBindingOwner(work_TypedBodyTemplate.write(actual), value.definition)))
    .field("attributes", value => sequenceWork("[HirAttribute]", value.attributes, actual => read.work_HirAttribute.write(actual)))
    .finish());
  const work_O_ClosureDecision__decided: TirRecordVisitPlan<RuleOutcome<ClosureDecision> & { readonly kind: "decided" }> = defineRecord<RuleOutcome<ClosureDecision> & { readonly kind: "decided" }>("O<ClosureDecision>", "decided", null, null, fields => fields
    .field("decision", value => read.work_ClosureDecision.write(value.decision))
    .finish());
  const work_O_ClosureDecision__deferred: TirRecordVisitPlan<RuleOutcome<ClosureDecision> & { readonly kind: "deferred" }> = defineRecord<RuleOutcome<ClosureDecision> & { readonly kind: "deferred" }>("O<ClosureDecision>", "deferred", null, null, fields => fields
    .field("deferred", value => read.work_DeferredDecision.write(value.deferred))
    .finish());
  const work_O_ClosureDecision_: TirRecordVisitPlan<RuleOutcome<ClosureDecision>> = unionRecord<RuleOutcome<ClosureDecision>>((value: RuleOutcome<ClosureDecision>): TirTypedRecordWork => {
    switch (value.kind) {
      case "decided": return work_O_ClosureDecision__decided.write(value);
      case "deferred": return work_O_ClosureDecision__deferred.write(value);
    }
  });
  const work_TypedClosure: TirRecordVisitPlan<TypedClosure> = defineRecord<TypedClosure>("TypedClosure", "TypedClosure", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("callable", value => work_TypedCallable.write(value.callable))
    .field("closure", value => work_O_ClosureDecision_.write(value.closure))
    .finish());
  const work_TypedClass: TirRecordVisitPlan<TypedClass> = defineRecord<TypedClass>("TypedClass", "TypedClass", null, null, fields => fields
    .field("definition", value => referenceWork("def", value.definition))
    .field("parameters", value => sequenceWork("[TypeParameter]", value.parameters, actual => read.work_TypeParameter.write(actual)))
    .field("type", value => referenceWork("t", value.type))
    .field("heritage", value => sequenceWork("[t]", value.heritage, actual => referenceWork("t", actual)))
    .field("members", value => sequenceWork("[def]", value.members, actual => referenceWork("def", actual)))
    .field("attributes", value => sequenceWork("[HirAttribute]", value.attributes, actual => read.work_HirAttribute.write(actual)))
    .finish());
  const work_TypedClassValue: TirRecordVisitPlan<TypedClassValue> = defineRecord<TypedClassValue>("TypedClassValue", "TypedClassValue", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("convertedType", value => referenceWork("t", value.convertedType))
    .field("conversion", value => read.work_ConversionDecision.write(value.conversion))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .field("demand", value => read.work_TirDemand.write(value.demand))
    .field("declaration", value => work_TypedClass.write(value.declaration))
    .finish());
  const work_TypedHeritage: TirRecordVisitPlan<TypedHeritage> = defineRecord<TypedHeritage>("TypedHeritage", "TypedHeritage", null, null, fields => fields
    .field("types", value => sequenceWork("[t]", value.types, actual => referenceWork("t", actual)))
    .finish());
  const work_TypedInterface: TirRecordVisitPlan<TypedInterface> = defineRecord<TypedInterface>("TypedInterface", "TypedInterface", null, null, fields => fields
    .field("definition", value => referenceWork("def", value.definition))
    .field("parameters", value => sequenceWork("[TypeParameter]", value.parameters, actual => read.work_TypeParameter.write(actual)))
    .field("type", value => referenceWork("t", value.type))
    .field("members", value => sequenceWork("[def]", value.members, actual => referenceWork("def", actual)))
    .finish());
  const work_TypedAlias: TirRecordVisitPlan<TypedAlias> = defineRecord<TypedAlias>("TypedAlias", "TypedAlias", null, null, fields => fields
    .field("definition", value => referenceWork("def", value.definition))
    .field("parameters", value => sequenceWork("[TypeParameter]", value.parameters, actual => read.work_TypeParameter.write(actual)))
    .field("type", value => referenceWork("t", value.type))
    .finish());
  const work_TypedEnum: TirRecordVisitPlan<TypedEnum> = defineRecord<TypedEnum>("TypedEnum", "TypedEnum", null, null, fields => fields
    .field("definition", value => referenceWork("def", value.definition))
    .field("type", value => referenceWork("t", value.type))
    .field("members", value => sequenceWork("[def]", value.members, actual => referenceWork("def", actual)))
    .finish());
  const work_TypedStorageDeclaration: TirRecordVisitPlan<TypedStorageDeclaration> = defineRecord<TypedStorageDeclaration>("TypedStorageDeclaration", "TypedStorageDeclaration", null, null, fields => fields
    .field("definition", value => referenceWork("def", value.definition))
    .field("storage", value => referenceWork("t", value.storage))
    .field("initializer", value => nullableWork(value.initializer, actual => scalarWork("body", actual)))
    .field("attributes", value => sequenceWork("[HirAttribute]", value.attributes, actual => read.work_HirAttribute.write(actual)))
    .finish());
  const work_TypedClassField: TirRecordVisitPlan<TypedClassField> = defineRecord<TypedClassField>("TypedClassField", "TypedClassField", null, null, fields => fields
    .field("definition", value => referenceWork("def", value.definition))
    .field("storage", value => referenceWork("t", value.storage))
    .field("initializer", value => nullableWork(value.initializer, actual => scalarWork("body", actual)))
    .field("attributes", value => sequenceWork("[HirAttribute]", value.attributes, actual => read.work_HirAttribute.write(actual)))
    .field("placement", value => scalarWork("ClassFieldPlacement", value.placement))
    .finish());
  const work_TypedStaticBlock: TirRecordVisitPlan<TypedStaticBlock> = defineRecord<TypedStaticBlock>("TypedStaticBlock", "TypedStaticBlock", null, null, fields => fields
    .field("template", value => work_TypedBodyTemplate.write(value.template))
    .finish());
  const work_TypedIndexDeclaration: TirRecordVisitPlan<TypedIndexDeclaration> = defineRecord<TypedIndexDeclaration>("TypedIndexDeclaration", "TypedIndexDeclaration", null, null, fields => fields
    .field("definition", value => referenceWork("def", value.definition))
    .field("key", value => referenceWork("t", value.key))
    .field("read", value => referenceWork("t", value.read))
    .field("write", value => nullableWork(value.write, actual => referenceWork("t", actual)))
    .finish());
  const work_TypedType: TirRecordVisitPlan<TypedType> = defineRecord<TypedType>("TypedType", "TypedType", null, null, fields => fields
    .field("type", value => referenceWork("t", value.type))
    .field("declarations", value => sequenceWork("[def]", value.declarations, actual => referenceWork("def", actual)))
    .finish());
  const work_TypedPredicate: TirRecordVisitPlan<TypedPredicate> = defineRecord<TypedPredicate>("TypedPredicate", "TypedPredicate", null, null, fields => fields
    .field("parameter", value => referenceWork("def", value.parameter))
    .field("narrowed", value => nullableWork(value.narrowed, actual => referenceWork("t", actual)))
    .field("asserts", value => scalarWork("boolean", value.asserts))
    .finish());
  const work_TypedTypeParameter: TirRecordVisitPlan<TypedTypeParameter> = defineRecord<TypedTypeParameter>("TypedTypeParameter", "TypedTypeParameter", null, null, fields => fields
    .field("parameter", value => read.work_TypeParameter.write(value.parameter))
    .finish());
  const work_TypedImport: TirRecordVisitPlan<TypedImport> = defineRecord<TypedImport>("TypedImport", "TypedImport", null, null, fields => fields
    .field("target", value => read.work_ImportTarget.write(value.target))
    .finish());
  const work_TypedImportBinding: TirRecordVisitPlan<TypedImportBinding> = defineRecord<TypedImportBinding>("TypedImportBinding", "TypedImportBinding", null, null, fields => fields
    .field("binding", value => read.work_SourceNodeRef.write(value.binding))
    .finish());
  const work_TypedModuleReference: TirRecordVisitPlan<TypedModuleReference> = defineRecord<TypedModuleReference>("TypedModuleReference", "TypedModuleReference", null, null, fields => fields
    .field("target", value => read.work_ImportTarget.write(value.target))
    .finish());
  const work_TypedExport: TirRecordVisitPlan<TypedExport> = defineRecord<TypedExport>("TypedExport", "TypedExport", null, null, fields => fields
    .field("target", value => nullableWork(value.target, actual => read.work_ImportTarget.write(actual)))
    .finish());
  const work_TypedExportBinding: TirRecordVisitPlan<TypedExportBinding> = defineRecord<TypedExportBinding>("TypedExportBinding", "TypedExportBinding", null, null, fields => fields
    .field("binding", value => read.work_SourceNodeRef.write(value.binding))
    .finish());
  const work_TypedNamespaceExport: TirRecordVisitPlan<TypedNamespaceExport> = defineRecord<TypedNamespaceExport>("TypedNamespaceExport", "TypedNamespaceExport", null, null, fields => fields
    .field("definition", value => referenceWork("def", value.definition))
    .field("binding", value => read.work_SourceNodeRef.write(value.binding))
    .finish());
  const work_TypedExportAssignment: TirRecordVisitPlan<TypedExportAssignment> = defineRecord<TypedExportAssignment>("TypedExportAssignment", "TypedExportAssignment", null, null, fields => fields
    .field("definition", value => referenceWork("def", value.definition))
    .field("type", value => referenceWork("t", value.type))
    .finish());
  const work_TypedNamespace: TirRecordVisitPlan<TypedNamespace> = defineRecord<TypedNamespace>("TypedNamespace", "TypedNamespace", null, null, fields => fields
    .field("definition", value => referenceWork("def", value.definition))
    .field("type", value => referenceWork("t", value.type))
    .field("template", value => nullableWork(value.template, actual => work_TypedBodyTemplate.write(actual)))
    .finish());
  const work_TypedSourceFile: TirRecordVisitPlan<TypedSourceFile> = defineRecord<TypedSourceFile>("TypedSourceFile", "TypedSourceFile", null, null, fields => fields
    .field("module", value => scalarWork("mod", value.module))
    .field("template", value => nullableWork(value.template, actual => work_TypedBodyTemplate.write(actual)))
    .finish());
  const work_ClassDeclaration: (value: ClassDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ClassDeclaration<TypedPhase>>("ClassDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("name", value => nullableWork(value.name, actual => syntaxReference("$Identifier", actual)))
    .field("typeParameters", value => nullableWork(value.typeParameters, actual => read.work_L_TypeParameterDeclaration_.write(actual)))
    .field("heritageClauses", value => nullableWork(value.heritageClauses, actual => read.work_L_HeritageClause_.write(actual)))
    .field("members", value => read.work_L_ClassElement_.write(value.members))
    .field("tsonic", value => work_TypedClass.write(value.tsonic))
    .finish());
  const work_ClassExpression: (value: ClassExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ClassExpression<TypedPhase>>("ClassExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("name", value => nullableWork(value.name, actual => syntaxReference("$Identifier", actual)))
    .field("typeParameters", value => nullableWork(value.typeParameters, actual => read.work_L_TypeParameterDeclaration_.write(actual)))
    .field("heritageClauses", value => nullableWork(value.heritageClauses, actual => read.work_L_HeritageClause_.write(actual)))
    .field("members", value => read.work_L_ClassElement_.write(value.members))
    .field("tsonic", value => work_TypedClassValue.write(value.tsonic))
    .finish());
  const work_HeritageClause: (value: HeritageClause<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<HeritageClause<TypedPhase>>("HeritageClause", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("token", value => scalarWork("HeritageToken", value.token))
    .field("types", value => read.work_L_ExpressionWithTypeArguments_.write(value.types))
    .field("tsonic", value => work_TypedHeritage.write(value.tsonic))
    .finish());
  const work_InterfaceDeclaration: (value: InterfaceDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<InterfaceDeclaration<TypedPhase>>("InterfaceDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("name", value => syntaxReference("$Identifier", value.name))
    .field("typeParameters", value => nullableWork(value.typeParameters, actual => read.work_L_TypeParameterDeclaration_.write(actual)))
    .field("heritageClauses", value => nullableWork(value.heritageClauses, actual => read.work_L_HeritageClause_.write(actual)))
    .field("members", value => read.work_L_TypeElement_.write(value.members))
    .field("tsonic", value => work_TypedInterface.write(value.tsonic))
    .finish());
  const work_TypeAliasDeclaration: (value: TypeAliasDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<TypeAliasDeclaration<TypedPhase>>("TypeAliasDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("name", value => syntaxReference("$Identifier", value.name))
    .field("typeParameters", value => nullableWork(value.typeParameters, actual => read.work_L_TypeParameterDeclaration_.write(actual)))
    .field("type", value => syntaxReference("$TypeNode", value.type))
    .field("tsonic", value => work_TypedAlias.write(value.tsonic))
    .finish());
  const work_EnumMember: (value: EnumMember<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<EnumMember<TypedPhase>>("EnumMember", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("name", value => syntaxReference("$PropertyName", value.name))
    .field("postfixToken", value => nullableWork(value.postfixToken, actual => syntaxReference("$PostfixToken", actual)))
    .field("initializer", value => nullableWork(value.initializer, actual => syntaxReference("$Expression", actual)))
    .field("tsonic", value => work_TypedStorageDeclaration.write(value.tsonic))
    .finish());
  const work_EnumDeclaration: (value: EnumDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<EnumDeclaration<TypedPhase>>("EnumDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("name", value => syntaxReference("$Identifier", value.name))
    .field("members", value => read.work_L_EnumMember_.write(value.members))
    .field("tsonic", value => work_TypedEnum.write(value.tsonic))
    .finish());
  const work_TypedVariableList: TirRecordVisitPlan<TypedVariableList> = unionRecord<TypedVariableList>((value: TypedVariableList): TirTypedRecordWork => {
    switch (value.role) {
      case "ordinary": return work_TypedVariableList_ordinary.write(value);
      case "using": return work_TypedVariableList_using.write(value);
    }
  });
  return { work_TypedBindingElement, work_TypedBinding, work_TypedBindingPattern, work_TypedParameter, work_TypedVariableList_ordinary, work_TypedVariableList_using, work_TypedBodyTemplate, work_TypedCallable, work_TypedClosure, work_TypedClass, work_TypedClassValue, work_TypedHeritage, work_TypedInterface, work_TypedAlias, work_TypedEnum, work_TypedStorageDeclaration, work_TypedClassField, work_TypedStaticBlock, work_TypedIndexDeclaration, work_TypedType, work_TypedPredicate, work_TypedTypeParameter, work_TypedImport, work_TypedImportBinding, work_TypedModuleReference, work_TypedExport, work_TypedExportBinding, work_TypedNamespaceExport, work_TypedExportAssignment, work_TypedNamespace, work_TypedSourceFile, work_ClassDeclaration, work_ClassExpression, work_HeritageClause, work_InterfaceDeclaration, work_TypeAliasDeclaration, work_EnumMember, work_EnumDeclaration, work_TypedVariableList };
};
