import { unionRecord } from "./visit-layouts.js";
import type { TirRecordVisitPlan, TirRecordFields, TirSyntaxFields, TirTypedWork } from "./visit-layouts.js";
import type { TirAccessorApplication, TirClassReceiver, TirEnumResolution, TirFormal, TirDefaultInitializer, TirIndirectApplication, TirIndirectCallee, TirModuleRoot, TirModuleStatement, TirOrdinaryApplication, TirReadyCallable, TirVirtualApplication, TirVirtualCallee } from "./contract.js";
import type { BlockOrExpression, FunctionDeclarationHeader, SourceFileHeader } from "../ir-hir/contract.js";
import { decodeBodyId } from "../ids/index.js";
import type {
  BackedConversionIdentity, ConversionDecision, ConversionIdentity, ForwardedCallee, ForwardedFormalResult, MemberSelection, ResolvedCallee, TargetAccess, TirApplication, TirArgument, TirBody, TirDemand, TirLocal, TirProtocol, TirProtocolStep, TirResolution, TirRestPart, TirSelection, TypedCallable, TypedClosure, TypedOperation, TypedOperationOf, TypedPhase, TypedSourceFile, TypedStaticBlock
} from "./contract.js";
import type {
  ArtifactBindings, BindingVector, BodyInstance, TypeEvidence
} from "../ir-types/contract.js";
import type {
  ItemNodeRef, LocalRef, Origin, SourceNodeRef
} from "../ids/contract.js";
import type {
  ArrowFunction, Block, CheckJsDirective, ClassStaticBlockDeclaration, CommentDirective, ConstructorDeclaration, FunctionDeclaration, FunctionExpression, GetAccessorDeclaration, HirLexicalScope, ImportTarget, MethodDeclaration, ModifierList, NodeList, ParameterDeclaration, Pragma, SetAccessorDeclaration, SourceFile, Statement, TextRange, TypeParameterDeclaration
} from "../ir-hir/contract.js";
import type {
  ApplicationDecision, BodyCaptureRow, DeferredDecision, EmbeddingDecision, MemberDecision, RefinementDecision, RuleOutcome
} from "../ir-infer/contract.js";
import type { TirVisitKernel, TirTypedRecordWork } from "./visit-layouts.js";
import { checkedSyntaxReference, roleSyntaxReference, scalarWork, referenceWork, syntaxReference, nullableWork, sequenceWork, withBindingOwner } from "./visit-layouts.js";

export interface BodyVisitReads {
  readonly work_ApplicationDecision: TirRecordVisitPlan<ApplicationDecision>;
  readonly work_BodyCaptureRow: TirRecordVisitPlan<BodyCaptureRow>;
  readonly work_ArtifactBindings: TirRecordVisitPlan<ArtifactBindings>;
  readonly work_BindingVector: TirRecordVisitPlan<BindingVector>;
  readonly work_BodyInstance: TirRecordVisitPlan<BodyInstance>;
  readonly classReceiver: TirRecordVisitPlan<TirClassReceiver>;
  readonly work_CheckJsDirective: TirRecordVisitPlan<CheckJsDirective>;
  readonly work_CommentDirective: TirRecordVisitPlan<CommentDirective>;
  readonly work_DeferredDecision: TirRecordVisitPlan<DeferredDecision>;
  readonly work_EmbeddingDecision: TirRecordVisitPlan<EmbeddingDecision>;
  readonly work_HirLexicalScope: TirRecordVisitPlan<HirLexicalScope>;
  readonly work_ImportTarget: TirRecordVisitPlan<ImportTarget>;
  readonly work_ItemNodeRef: TirRecordVisitPlan<ItemNodeRef>;
  readonly work_L_ParameterDeclaration_: TirRecordVisitPlan<NodeList<ParameterDeclaration<TypedPhase>>>;
  readonly work_L_Statement_: TirRecordVisitPlan<NodeList<Statement<TypedPhase>>>;
  readonly work_L_TypeParameterDeclaration_: TirRecordVisitPlan<NodeList<TypeParameterDeclaration<TypedPhase>>>;
  readonly work_LocalRef: TirRecordVisitPlan<LocalRef>;
  readonly work_NodeRef: TirRecordVisitPlan<ForwardedFormalResult["read"]>;
  readonly work_MemberDecision: TirRecordVisitPlan<MemberDecision>;
  readonly work_ModifierList: TirRecordVisitPlan<ModifierList<TypedPhase>>;
  readonly work_Origin: TirRecordVisitPlan<Origin>;
  readonly work_Pragma: TirRecordVisitPlan<Pragma>;
  readonly work_RefinementDecision: TirRecordVisitPlan<RefinementDecision>;
  readonly work_SourceNodeRef: TirRecordVisitPlan<SourceNodeRef>;
  readonly work_TextRange: TirRecordVisitPlan<TextRange>;
  readonly work_TypeEvidence: TirRecordVisitPlan<TypeEvidence>;
  readonly work_TypedCallable: TirRecordVisitPlan<TypedCallable>;
  readonly work_TypedClosure: TirRecordVisitPlan<TypedClosure>;
  readonly work_TypedOperation: TirRecordVisitPlan<TypedOperation>;
  readonly work_TypedOperation_conversion: TirRecordVisitPlan<TypedOperationOf<ConversionIdentity>>;
  readonly work_TypedOperation_backed: TirRecordVisitPlan<TypedOperationOf<BackedConversionIdentity>>;
  readonly work_TypedSourceFile: TirRecordVisitPlan<TypedSourceFile>;
  readonly work_TypedStaticBlock: TirRecordVisitPlan<TypedStaticBlock>;
}

export interface BodyVisitModel {
  readonly work_TirBody: TirRecordVisitPlan<TirBody>;
  readonly work_TirDefaultInitializer: TirRecordVisitPlan<TirDefaultInitializer>;
  readonly work_TirModuleRoot: (value: TirModuleRoot) => TirTypedRecordWork;
  readonly work_TirReadyCallable: (value: TirReadyCallable) => TirTypedRecordWork;
  readonly work_TirLocal: TirRecordVisitPlan<TirLocal>;
  readonly work_TirResolution_local: TirRecordVisitPlan<TirResolution & { readonly kind: "local" }>;
  readonly work_TirResolution_definition: TirRecordVisitPlan<TirResolution & { readonly kind: "definition" }>;
  readonly work_TirResolution_module: TirRecordVisitPlan<TirResolution & { readonly kind: "module" }>;
  readonly work_TirResolution_error: TirRecordVisitPlan<TirResolution & { readonly kind: "error" }>;
  readonly work_ResolvedCallee: TirRecordVisitPlan<ResolvedCallee>;
  readonly work_MemberSelection: TirRecordVisitPlan<MemberSelection>;
  readonly work_TirArgument_provided: TirRecordVisitPlan<TirArgument & { readonly kind: "provided" }>;
  readonly work_TirArgument_omitted: TirRecordVisitPlan<TirArgument & { readonly kind: "omitted" }>;
  readonly work_TirArgument_rest: TirRecordVisitPlan<TirArgument & { readonly kind: "rest" }>;
  readonly work_OmissionValue_absence: TirRecordVisitPlan<(TirArgument & { readonly kind: "omitted" })["value"] & { readonly kind: "absence" }>;
  readonly work_OmissionValue_initializer: TirRecordVisitPlan<(TirArgument & { readonly kind: "omitted" })["value"] & { readonly kind: "initializer" }>;
  readonly work_OmissionValue_empty_rest: TirRecordVisitPlan<(TirArgument & { readonly kind: "omitted" })["value"] & { readonly kind: "empty-rest" }>;
  readonly work_TirRestPart_value: TirRecordVisitPlan<TirRestPart & { readonly kind: "value" }>;
  readonly work_TirRestPart_spread: TirRecordVisitPlan<TirRestPart & { readonly kind: "spread" }>;
  readonly work_TirApplication: TirRecordVisitPlan<TirApplication>;
  readonly work_TirProtocolStep: TirRecordVisitPlan<TirProtocolStep>;
  readonly work_TirProtocol: TirRecordVisitPlan<TirProtocol>;
  readonly work_TirSelection_conditional: TirRecordVisitPlan<TirSelection & { readonly kind: "conditional" }>;
  readonly work_TirSelection_and: TirRecordVisitPlan<TirSelection & { readonly kind: "and" | "or" | "coalesce" }>;
  readonly work_TirSelection_or: TirRecordVisitPlan<TirSelection & { readonly kind: "and" | "or" | "coalesce" }>;
  readonly work_TirSelection_coalesce: TirRecordVisitPlan<TirSelection & { readonly kind: "and" | "or" | "coalesce" }>;
  readonly work_TirDemand_always: TirRecordVisitPlan<TirDemand & { readonly kind: "always" }>;
  readonly work_TirDemand_selected: TirRecordVisitPlan<TirDemand & { readonly kind: "selected" }>;
  readonly work_TirDemand_never: TirRecordVisitPlan<TirDemand & { readonly kind: "never" }>;
  readonly work_ConversionDecision_identity: TirRecordVisitPlan<ConversionDecision & { readonly kind: "identity" }>;
  readonly work_ConversionDecision_convert: TirRecordVisitPlan<ConversionDecision & { readonly kind: "convert" }>;
  readonly work_ConversionDecision_deferred: TirRecordVisitPlan<ConversionDecision & { readonly kind: "deferred" }>;
  readonly work_TargetAccess_write: TirRecordVisitPlan<TargetAccess & { readonly kind: "write" }>;
  readonly work_TargetAccess_read_write: TirRecordVisitPlan<TargetAccess & { readonly kind: "read-write" }>;
  readonly work_Block: (value: Block<TypedPhase>) => TirTypedRecordWork;
  readonly work_FunctionDeclaration: (value: FunctionDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_ConstructorDeclaration: (value: ConstructorDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_GetAccessorDeclaration: (value: GetAccessorDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_SetAccessorDeclaration: (value: SetAccessorDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_MethodDeclaration: (value: MethodDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_ClassStaticBlockDeclaration: (value: ClassStaticBlockDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_ArrowFunction: (value: ArrowFunction<TypedPhase>) => TirTypedRecordWork;
  readonly work_FunctionExpression: (value: FunctionExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_SourceFile: (value: SourceFile<TypedPhase>) => TirTypedRecordWork;
  readonly work_TirResolution: TirRecordVisitPlan<TirResolution>;
  readonly enumResolution: TirRecordVisitPlan<TirEnumResolution>;
  readonly work_TirArgument: TirRecordVisitPlan<TirArgument>;
  readonly work_OmissionValue: TirRecordVisitPlan<(TirArgument & { readonly kind: "omitted" })["value"]>;
  readonly work_TirRestPart: TirRecordVisitPlan<TirRestPart>;
  readonly work_TirSelection: TirRecordVisitPlan<TirSelection>;
  readonly work_TirDemand: TirRecordVisitPlan<TirDemand>;
  readonly work_ConversionDecision: TirRecordVisitPlan<ConversionDecision>;
  readonly work_TargetAccess: TirRecordVisitPlan<TargetAccess>;
  readonly work_O_TypedOperation__decided: TirRecordVisitPlan<RuleOutcome<TypedOperation> & { readonly kind: "decided" }>;
  readonly work_O_TypedOperation__deferred: TirRecordVisitPlan<RuleOutcome<TypedOperation> & { readonly kind: "deferred" }>;
  readonly work_O_TypedOperation_: TirRecordVisitPlan<RuleOutcome<TypedOperation>>;
  readonly work_O_MemberSelection__decided: TirRecordVisitPlan<RuleOutcome<MemberSelection> & { readonly kind: "decided" }>;
  readonly work_O_MemberSelection__deferred: TirRecordVisitPlan<RuleOutcome<MemberSelection> & { readonly kind: "deferred" }>;
  readonly work_O_MemberSelection_: TirRecordVisitPlan<RuleOutcome<MemberSelection>>;
  readonly work_O_TirApplication__decided: TirRecordVisitPlan<RuleOutcome<TirApplication> & { readonly kind: "decided" }>;
  readonly work_O_TirApplication__deferred: TirRecordVisitPlan<RuleOutcome<TirApplication> & { readonly kind: "deferred" }>;
  readonly work_O_TirApplication_: TirRecordVisitPlan<RuleOutcome<TirApplication>>;
  readonly work_O_TirProtocol__decided: TirRecordVisitPlan<RuleOutcome<TirProtocol> & { readonly kind: "decided" }>;
  readonly work_O_TirProtocol__deferred: TirRecordVisitPlan<RuleOutcome<TirProtocol> & { readonly kind: "deferred" }>;
  readonly work_O_TirProtocol_: TirRecordVisitPlan<RuleOutcome<TirProtocol>>;
  readonly work_O_ApplicationDecision__decided: TirRecordVisitPlan<RuleOutcome<ApplicationDecision> & { readonly kind: "decided" }>;
  readonly work_O_ApplicationDecision__deferred: TirRecordVisitPlan<RuleOutcome<ApplicationDecision> & { readonly kind: "deferred" }>;
  readonly work_O_ApplicationDecision_: TirRecordVisitPlan<RuleOutcome<ApplicationDecision>>;
}

export const createBodyVisits = (kernel: TirVisitKernel, read: BodyVisitReads): BodyVisitModel => {
  const { defineRecord, defineSyntaxRecord } = kernel;
  const bodyFields = <Value extends TirBody>(fields: TirRecordFields<Value>) => fields
    .field("body", value => scalarWork("body", value.body))
    .field("owner", value => referenceWork("def", value.owner))
    .field("bindings", value => withBindingOwner(read.work_ArtifactBindings.write(value.bindings), value.owner))
    .field("lexicalBindings", value => withBindingOwner(read.work_BindingVector.write(value.lexicalBindings), value.owner))
    .field("dependence", value => scalarWork("Dependence", value.dependence))
    .field("signature", value => referenceWork("sig", value.signature))
    .field("completion", value => referenceWork("t", value.completion))
    .field("yielded", value => nullableWork(value.yielded, actual => referenceWork("t", actual)))
    .field("sent", value => nullableWork(value.sent, actual => referenceWork("t", actual)))
    .field("params", value => sequenceWork("[$TirFormal]", value.params, node => roleSyntaxReference("$TirFormal", { kind: "formal", node })))
    .field("locals", value => sequenceWork("[TirLocal]", value.locals, actual => work_TirLocal.write(actual)))
    .field("root", value => value.root.kind === "SourceFile"
      ? roleSyntaxReference("$TirModuleRoot", { kind: "module-root", node: value.root }) : syntaxReference("$BlockOrExpression", value.root))
    .field("nestedBodies", value => sequenceWork("[body]", value.nestedBodies, actual => scalarWork("body", actual)))
    .field("captures", value => sequenceWork("[CaptureRow]", value.captures, actual => read.work_BodyCaptureRow.write(actual)))
    .field("scopes", value => sequenceWork("[HirLexicalScope]", value.scopes, actual => read.work_HirLexicalScope.write(actual)))
    .field("evidence", value => sequenceWork("[TypeEvidence]", value.evidence, actual => read.work_TypeEvidence.write(actual)))
    .field("asynchronous", value => scalarWork("boolean", value.asynchronous))
    .field("generator", value => scalarWork("boolean", value.generator))
    .field("reachesEnd", value => nullableWork(value.reachesEnd, end => scalarWork("boolean", end)));
  type ClassBody = TirBody & { readonly classReceiver: TirClassReceiver };
  const hasClassReceiver = (value: TirBody): value is ClassBody => value.classReceiver !== undefined;
  const body = defineRecord<TirBody>("TirBody", "TirBody", null, null, fields => bodyFields(fields).finish());
  const classBody = defineRecord<ClassBody>("TirClassBody", "TirClassBody", null, null, fields =>
    bodyFields(fields.field("classReceiver", value => read.classReceiver.write(value.classReceiver)))
      .finish());
  const work_TirBody = unionRecord<TirBody>(value => hasClassReceiver(value) ? classBody.write(value) : body.write(value));
  const noneInitializer = defineRecord<Extract<TirDefaultInitializer, { readonly kind: "none" }>>("TirDefaultInitializer", "none",
    null, null, fields => fields.finish());
  const checkedInitializer = defineRecord<Extract<TirDefaultInitializer, { readonly kind: "checked-default" }>>("TirDefaultInitializer", "checked-default", null, null, fields => fields.field("root", value => checkedSyntaxReference("$CheckedExpression", value.root))
      .finish());
  const readyInitializer = defineRecord<Extract<TirDefaultInitializer, { readonly kind: "ready-default" }>>("TirDefaultInitializer", "ready-default", null, null, fields => fields.field("root", value => syntaxReference("$Expression", value.root))
      .finish());
  const work_TirDefaultInitializer = unionRecord<TirDefaultInitializer>(value => value.kind === "none"
    ? noneInitializer.write(value) : value.kind === "checked-default" ? checkedInitializer.write(value) : readyInitializer.write(value));
  const readyStatement = defineRecord<Extract<TirModuleStatement, { readonly kind: "ready-statement" }>>("TirModuleStatement", "ready-statement", null, null, fields => fields.field("node", value => syntaxReference("$ReadyStatement", value.node)).finish());
  const checkedDeclaration = defineRecord<Extract<TirModuleStatement, { readonly kind: "checked-declaration" }>>("TirModuleStatement", "checked-declaration", null, null, fields => fields.field("node", value => checkedSyntaxReference("$CheckedDeclaration", value.node))
      .finish());
  const readyCallable = defineRecord<Extract<TirModuleStatement, { readonly kind: "ready-callable" }>>("TirModuleStatement", "ready-callable", null, null, fields => fields.field("node", value => roleSyntaxReference("$TirReadyCallable", { kind: "ready-callable", node: value.node })).finish());
  const statementSlot = unionRecord<TirModuleStatement>(value => value.kind === "ready-statement"
    ? readyStatement.write(value) : value.kind === "checked-declaration" ? checkedDeclaration.write(value) : readyCallable.write(value));
  const nodeList = <Value>(element: string, write: (value: Value) => TirTypedWork): TirRecordVisitPlan<NodeList<Value>> =>
    defineRecord<NodeList<Value>>("NodeList", "NodeList", null, null, fields => fields
      .field("loc", value => read.work_TextRange.write(value.loc))
      .field("nodes", value => sequenceWork(element, value.nodes, write))
      .finish());
  const chapterStatements = nodeList("[TirModuleStatement]", statementSlot.write);
  const work_TirLocal: TirRecordVisitPlan<TirLocal> = defineRecord<TirLocal>("TirLocal", "TirLocal", null, null, fields => fields
    .field("id", value => referenceWork("l", value.id))
    .field("declaration", value => read.work_SourceNodeRef.write(value.declaration))
    .field("name", value => scalarWork("string", value.name))
    .field("role", value => scalarWork("LocalRole", value.role))
    .field("capturedFrom", value => nullableWork(value.capturedFrom, actual => read.work_LocalRef.write(actual)))
    .field("mutable", value => scalarWork("boolean", value.mutable))
    .field("storage", value => referenceWork("t", value.storage))
    .finish());
  const work_TirResolution_local: TirRecordVisitPlan<TirResolution & { readonly kind: "local" }> = defineRecord<TirResolution & { readonly kind: "local" }>("TirResolution", "local", null, null, fields => fields
    .field("local", value => read.work_LocalRef.write(value.local))
    .finish());
  const intrinsicValue: TirRecordVisitPlan<Extract<TirResolution, { readonly kind: "intrinsic-value" }>> =
    defineRecord<Extract<TirResolution, { readonly kind: "intrinsic-value" }>>("TirResolution",
      "intrinsic-value", null, null, fields => fields
        .field("intrinsic", value => scalarWork("'undefined", value.intrinsic))
        .finish());
  const work_TirResolution_definition: TirRecordVisitPlan<TirResolution & { readonly kind: "definition" }> = defineRecord<TirResolution & { readonly kind: "definition" }>("TirResolution", "definition", null, null, fields => fields
    .field("definition", value => referenceWork("def", value.definition))
    .field("aliases", value => sequenceWork("[SourceNodeRef]", value.aliases, actual => read.work_SourceNodeRef.write(actual)))
    .finish());
  const staticResolution = defineRecord<Extract<TirResolution, { readonly kind: "static" }>>("TirResolution",
    "static", null, null, fields => fields
      .field("declaration", value => read.work_ItemNodeRef.write(value.declaration))
      .field("aliases", value => sequenceWork("[SourceNodeRef]", value.aliases, actual => read.work_SourceNodeRef.write(actual)))
      .finish());
  const initializerResolution = defineRecord<Extract<TirResolution, { readonly kind: "initializer-constant" }>>(
    "TirResolution", "initializer-constant", null, null, fields => fields
      .field("declaration", value => read.work_ItemNodeRef.write(value.declaration))
      .field("aliases", value => sequenceWork("[SourceNodeRef]", value.aliases, actual => read.work_SourceNodeRef.write(actual)))
      .field("initializer", value => withBindingOwner(read.work_BodyInstance.write(value.initializer), value.declaration.owner))
      .finish());
  const enumResolution = defineRecord<TirEnumResolution>("TirResolution",
    "enum-member", null, null, fields => fields
      .field("declaration", value => read.work_ItemNodeRef.write(value.declaration))
      .field("bindings", value => withBindingOwner(read.work_ArtifactBindings.write(value.bindings), value.declaration.owner))
      .field("aliases", value => sequenceWork("[SourceNodeRef]", value.aliases, actual => read.work_SourceNodeRef.write(actual)))
      .finish());
  const layoutReference = defineRecord<Extract<TirResolution, { readonly kind: "layout-descriptor" }>>(
    "TirResolution", "layout-descriptor", null, null, fields => fields
      .field("descriptor", value => read.work_SourceNodeRef.write(value.descriptor))
      .finish());
  const work_TirResolution_module: TirRecordVisitPlan<TirResolution & { readonly kind: "module" }> = defineRecord<TirResolution & { readonly kind: "module" }>("TirResolution", "module", null, null, fields => fields
    .field("target", value => read.work_ImportTarget.write(value.target))
    .finish());
  const work_TirResolution_error: TirRecordVisitPlan<TirResolution & { readonly kind: "error" }> = defineRecord<TirResolution & { readonly kind: "error" }>("TirResolution", "error", null, null, fields => fields
    .field("diagnostic", value => scalarWork("number", value.diagnostic))
    .finish());
  const ordinaryCallee: TirRecordVisitPlan<ResolvedCallee> = defineRecord<ResolvedCallee>("ResolvedCallee", "ResolvedCallee", null, null, fields => fields
    .field("decision", value => read.work_ApplicationDecision.write(value.decision))
    .field("activation", value => nullableWork(value.activation,
      actual => withBindingOwner(read.work_BodyInstance.write(actual), value.decision.api.declaration)))
    .finish());
  const forwardedResult = defineRecord<ForwardedFormalResult>("ForwardedFormalResult", "ForwardedFormalResult", null, null, fields => fields
    .field("formal", value => referenceWork("def", value.formal))
    .field("local", value => read.work_LocalRef.write(value.local))
    .field("read", value => read.work_NodeRef.write(value.read))
    .field("returned", value => read.work_NodeRef.write(value.returned))
    .field("physical", value => referenceWork("t", value.physical))
    .finish());
  const forwardedCallee = defineRecord<ForwardedCallee>("ForwardedCallee", "ForwardedCallee", null, null, fields => fields
    .field("decision", value => read.work_ApplicationDecision.write(value.decision))
    .field("activation", value => withBindingOwner(read.work_BodyInstance.write(value.activation), value.decision.api.declaration))
    .field("forwarding", value => forwardedResult.write(value.forwarding))
    .finish());
  const work_ResolvedCallee = unionRecord<ResolvedCallee>(value => value.forwarding === undefined ? ordinaryCallee.write(value) : forwardedCallee.write(value));
  const work_TirAccessorApplication = defineRecord<TirAccessorApplication>("TirAccessorApplication", "TirAccessorApplication", null, null, fields => fields
    .field("signature", value => referenceWork("sig", value.signature))
    .field("bindings", value => read.work_BindingVector.write(value.bindings))
    .finish());
  const work_MemberSelection: TirRecordVisitPlan<MemberSelection> = defineRecord<MemberSelection>("MemberSelection", "MemberSelection", null, value => ({ kind: "member-selection", value }), fields => fields
    .field("decision", value => read.work_MemberDecision.write(value.decision))
    .field("getter", value => nullableWork(value.getter, actual =>
      withBindingOwner(work_TirAccessorApplication.write(actual), value.decision.getter?.declaration ?? null)))
    .field("setter", value => nullableWork(value.setter, actual =>
      withBindingOwner(work_TirAccessorApplication.write(actual), value.decision.setter?.declaration ?? null)))
    .finish());
  const work_TirArgument_provided: TirRecordVisitPlan<TirArgument & { readonly kind: "provided" }> = defineRecord<TirArgument & { readonly kind: "provided" }>("TirArgument", "provided", null, null, fields => fields
    .field("parameter", value => scalarWork("number", value.parameter))
    .field("expression", value => referenceWork("n", value.expression))
    .finish());
  const work_TirArgument_omitted: TirRecordVisitPlan<TirArgument & { readonly kind: "omitted" }> = defineRecord<TirArgument & { readonly kind: "omitted" }>("TirArgument", "omitted", null, null, fields => fields
    .field("parameter", value => scalarWork("number", value.parameter))
    .field("value", value => work_OmissionValue.write(value.value))
    .finish());
  const work_TirArgument_rest: TirRecordVisitPlan<TirArgument & { readonly kind: "rest" }> = defineRecord<TirArgument & { readonly kind: "rest" }>("TirArgument", "rest", null, null, fields => fields
    .field("parameter", value => scalarWork("number", value.parameter))
    .field("parts", value => sequenceWork("[TirRestPart]", value.parts, actual => work_TirRestPart.write(actual)))
    .finish());
  const work_OmissionValue_absence: TirRecordVisitPlan<(TirArgument & { readonly kind: "omitted" })["value"] & { readonly kind: "absence" }> = defineRecord<(TirArgument & { readonly kind: "omitted" })["value"] & { readonly kind: "absence" }>("OmissionValue", "absence", null, null, fields => fields
    .finish());
  const work_OmissionValue_initializer: TirRecordVisitPlan<(TirArgument & { readonly kind: "omitted" })["value"] & { readonly kind: "initializer" }> = defineRecord<(TirArgument & { readonly kind: "omitted" })["value"] & { readonly kind: "initializer" }>("OmissionValue", "initializer", null, null, fields => fields
    .field("instance", value => {
      const selected = value.instance;
      const decoded = decodeBodyId(selected.body);
      const work = read.work_BodyInstance.write(selected);
      return decoded.kind === "decoded" ? withBindingOwner(work, decoded.value.owner) : work;
    })
    .finish());
  const work_OmissionValue_empty_rest: TirRecordVisitPlan<(TirArgument & { readonly kind: "omitted" })["value"] & { readonly kind: "empty-rest" }> = defineRecord<(TirArgument & { readonly kind: "omitted" })["value"] & { readonly kind: "empty-rest" }>("OmissionValue", "empty-rest", null, null, fields => fields
    .finish());
  const work_TirRestPart_value: TirRecordVisitPlan<TirRestPart & { readonly kind: "value" }> = defineRecord<TirRestPart & { readonly kind: "value" }>("TirRestPart", "value", null, null, fields => fields
    .field("expression", value => referenceWork("n", value.expression))
    .finish());
  const work_TirRestPart_spread: TirRecordVisitPlan<TirRestPart & { readonly kind: "spread" }> = defineRecord<TirRestPart & { readonly kind: "spread" }>("TirRestPart", "spread", null, null, fields => fields
    .field("expression", value => referenceWork("n", value.expression))
    .field("tuple", value => nullableWork(value.tuple, actual => sequenceWork("[t]", actual, actual => referenceWork("t", actual))))
    .finish());
  type DirectReceiver = NonNullable<TirOrdinaryApplication["receiver"]>;
  const classQualifier = defineRecord<Exclude<DirectReceiver, { readonly kind: "bound" }>>("ClassCallQualifier", "ClassCallQualifier", null, null, fields => fields
      .field("node", value => referenceWork("n", value.node))
      .field("sequenceTerminal", value => nullableWork(value.sequenceTerminal, node => referenceWork("n", node)))
      .finish());
  const boundReceiver = defineRecord<Extract<DirectReceiver, { readonly kind: "bound" }>>("BoundCallReceiver", "BoundCallReceiver", null, null, fields => fields
      .field("node", value => referenceWork("n", value.node))
      .field("carrier", value => referenceWork("t", value.carrier))
      .finish());
  const directReceiver = unionRecord<DirectReceiver>(value => "kind" in value ? boundReceiver.write(value) : classQualifier.write(value));
  const ordinaryApplication = defineRecord<TirOrdinaryApplication>("TirApplication", "TirApplication", null, null, fields => fields
    .field("callee", value => work_ResolvedCallee.write(value.callee))
    .field("receiver", value => nullableWork(value.receiver, receiver => directReceiver.write(receiver)))
    .field("arguments", value => sequenceWork("[TirArgument]", value.arguments, actual => work_TirArgument.write(actual)))
    .finish());
  const virtualCallee = defineRecord<TirVirtualCallee>("TirVirtualCallee", "TirVirtualCallee", null, null, fields => fields
    .field("decision", value => read.work_ApplicationDecision.write(value.decision))
    .field("receiver", value => referenceWork("n", value.receiver))
    .field("carrier", value => referenceWork("t", value.carrier))
    .finish());
  const virtualApplication = defineRecord<TirVirtualApplication>("TirVirtualApplication", "TirVirtualApplication", null, null, fields => fields
    .field("callee", value => virtualCallee.write(value.callee))
    .field("arguments", value => sequenceWork("[TirArgument]", value.arguments, actual => work_TirArgument.write(actual)))
    .finish());
  const indirectCallee = defineRecord<TirIndirectCallee>("TirIndirectCallee", "TirIndirectCallee", null, null, fields => fields
    .field("decision", value => read.work_ApplicationDecision.write(value.decision))
    .field("operand", value => referenceWork("n", value.operand))
    .finish());
  const indirectApplication = defineRecord<TirIndirectApplication>("TirIndirectApplication", "TirIndirectApplication", null, null, fields => fields
      .field("callee", value => indirectCallee.write(value.callee))
      .field("arguments", value => sequenceWork("[TirArgument]", value.arguments, actual => work_TirArgument.write(actual)))
      .finish());
  const work_TirApplication = unionRecord<TirApplication>(value => !("kind" in value) ? ordinaryApplication.write(value)
    : value.kind === "virtual" ? virtualApplication.write(value) : indirectApplication.write(value));
  const work_TirProtocolStep: TirRecordVisitPlan<TirProtocolStep> = defineRecord<TirProtocolStep>("TirProtocolStep", "TirProtocolStep", null, null, fields => fields
    .field("role", value => scalarWork("ProtocolStepRole", value.role))
    .field("operation", value => read.work_TypedOperation.write(value.operation))
    .field("callee", value => nullableWork(value.callee, actual => work_ResolvedCallee.write(actual)))
    .finish());
  const work_TirProtocol: TirRecordVisitPlan<TirProtocol> = defineRecord<TirProtocol>("TirProtocol", "TirProtocol", null, null, fields => fields
    .field("kind", value => scalarWork("TirProtocolKind", value.kind))
    .field("asynchronous", value => scalarWork("boolean", value.asynchronous))
    .field("steps", value => sequenceWork("[TirProtocolStep]", value.steps, actual => work_TirProtocolStep.write(actual)))
    .field("value", value => referenceWork("t", value.value))
    .field("completion", value => referenceWork("t", value.completion))
    .field("sent", value => nullableWork(value.sent, actual => referenceWork("t", actual)))
    .field("thrown", value => referenceWork("t", value.thrown))
    .finish());
  const work_TirSelection_conditional: TirRecordVisitPlan<TirSelection & { readonly kind: "conditional" }> = defineRecord<TirSelection & { readonly kind: "conditional" }>("TirSelection", "conditional", null, null, fields => fields
    .field("control", value => referenceWork("n", value.control))
    .field("whenTrue", value => referenceWork("n", value.whenTrue))
    .field("whenFalse", value => referenceWork("n", value.whenFalse))
    .field("disposition", value => scalarWork("ConditionalDisposition", value.disposition))
    .finish());
  const work_TirSelection_and: TirRecordVisitPlan<TirSelection & { readonly kind: "and" | "or" | "coalesce" }> = defineRecord<TirSelection & { readonly kind: "and" | "or" | "coalesce" }>("TirSelection", "and", null, null, fields => fields
    .field("control", value => referenceWork("n", value.control))
    .field("right", value => referenceWork("n", value.right))
    .field("disposition", value => scalarWork("LogicalDisposition", value.disposition))
    .finish());
  const work_TirSelection_or: TirRecordVisitPlan<TirSelection & { readonly kind: "and" | "or" | "coalesce" }> = defineRecord<TirSelection & { readonly kind: "and" | "or" | "coalesce" }>("TirSelection", "or", null, null, fields => fields
    .field("control", value => referenceWork("n", value.control))
    .field("right", value => referenceWork("n", value.right))
    .field("disposition", value => scalarWork("LogicalDisposition", value.disposition))
    .finish());
  const work_TirSelection_coalesce: TirRecordVisitPlan<TirSelection & { readonly kind: "and" | "or" | "coalesce" }> = defineRecord<TirSelection & { readonly kind: "and" | "or" | "coalesce" }>("TirSelection", "coalesce", null, null, fields => fields
    .field("control", value => referenceWork("n", value.control))
    .field("right", value => referenceWork("n", value.right))
    .field("disposition", value => scalarWork("LogicalDisposition", value.disposition))
    .finish());
  const work_TirDemand_always: TirRecordVisitPlan<TirDemand & { readonly kind: "always" }> = defineRecord<TirDemand & { readonly kind: "always" }>("TirDemand", "always", null, null, fields => fields
    .finish());
  const work_TirDemand_selected: TirRecordVisitPlan<TirDemand & { readonly kind: "selected" }> = defineRecord<TirDemand & { readonly kind: "selected" }>("TirDemand", "selected", null, null, fields => fields
    .field("control", value => referenceWork("n", value.control))
    .field("when", value => scalarWork("DemandCondition", value.when))
    .finish());
  const work_TirDemand_never: TirRecordVisitPlan<TirDemand & { readonly kind: "never" }> = defineRecord<TirDemand & { readonly kind: "never" }>("TirDemand", "never", null, null, fields => fields
    .field("control", value => referenceWork("n", value.control))
    .finish());
  const work_ConversionDecision_identity: TirRecordVisitPlan<ConversionDecision & { readonly kind: "identity" }> = defineRecord<ConversionDecision & { readonly kind: "identity" }>("ConversionDecision", "identity", null, null, fields => fields
    .finish());
  const work_ConversionDecision_convert: TirRecordVisitPlan<ConversionDecision & { readonly kind: "convert" }> = defineRecord<ConversionDecision & { readonly kind: "convert" }>("ConversionDecision", "convert", null, null, fields => fields
    .field("role", value => scalarWork("FlowRole", value.role))
    .field("operation", value => read.work_TypedOperation_conversion.write(value.operation))
    .finish());
  const work_ConversionDecision_backed_convert: TirRecordVisitPlan<ConversionDecision & { readonly kind: "backed-convert" }> = defineRecord<ConversionDecision & { readonly kind: "backed-convert" }>("ConversionDecision", "backed-convert", null, null, fields => fields
    .field("role", value => scalarWork("FlowRole", value.role))
    .field("embedding", value => read.work_EmbeddingDecision.write(value.embedding))
    .field("operation", value => read.work_TypedOperation_backed.write(value.operation))
    .finish());
  const work_ConversionDecision_deferred: TirRecordVisitPlan<ConversionDecision & { readonly kind: "deferred" }> = defineRecord<ConversionDecision & { readonly kind: "deferred" }>("ConversionDecision", "deferred", null, null, fields => fields
    .field("deferred", value => read.work_DeferredDecision.write(value.deferred))
    .finish());
  const work_TargetAccess_write: TirRecordVisitPlan<TargetAccess & { readonly kind: "write" }> = defineRecord<TargetAccess & { readonly kind: "write" }>("TargetAccess", "write", null, null, fields => fields
    .field("storage", value => referenceWork("t", value.storage))
    .finish());
  const work_TargetAccess_read_write: TirRecordVisitPlan<TargetAccess & { readonly kind: "read-write" }> = defineRecord<TargetAccess & { readonly kind: "read-write" }>("TargetAccess", "read-write", null, null, fields => fields
    .field("storage", value => referenceWork("t", value.storage))
    .field("read", value => referenceWork("t", value.read))
    .field("narrowing", value => nullableWork(value.narrowing, actual => read.work_RefinementDecision.write(actual)))
    .field("evidenceIndex", value => nullableWork(value.evidenceIndex, actual => scalarWork("number", actual)))
    .finish());
  const work_Block: (value: Block<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<Block<TypedPhase>>("Block", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("statements", value => read.work_L_Statement_.write(value.statements))
    .field("multiLine", value => scalarWork("boolean", value.multiLine))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const functionFields = <Formal, Body, Value extends FunctionDeclarationHeader<TypedPhase> &
    { readonly parameters: NodeList<Formal>; readonly body: Body }>(
    fields: TirSyntaxFields<Value>, formals: TirRecordVisitPlan<NodeList<Formal>>,
    writeBody: (value: Body) => TirTypedWork,
  ) => fields
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("typeParameters", value => nullableWork(value.typeParameters, actual => read.work_L_TypeParameterDeclaration_.write(actual)))
    .field("parameters", value => formals.write(value.parameters))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("fullSignature", value => nullableWork(value.fullSignature, actual => syntaxReference("$TypeNode", actual)))
    .field("asteriskToken", value => nullableWork(value.asteriskToken, actual => syntaxReference("$AsteriskToken", actual)))
    .field("body", value => writeBody(value.body))
    .field("name", value => nullableWork(value.name, actual => syntaxReference("$Identifier", actual)))
    .field("tsonic", value => read.work_TypedCallable.write(value.tsonic));
  const work_FunctionDeclaration = defineSyntaxRecord<FunctionDeclaration<TypedPhase>>("FunctionDeclaration", value => value.kind,
    value => value, null, fields => functionFields<ParameterDeclaration<TypedPhase>, BlockOrExpression<TypedPhase> | null, FunctionDeclaration<TypedPhase>>(
      fields.syntaxHeader(read.work_Origin, read.work_TextRange),
      read.work_L_ParameterDeclaration_,
      value => nullableWork(value, actual => syntaxReference("$BlockOrExpression", actual)))
      .finish());
  const work_TirReadyCallable = kernel.defineRoleRecord<TirReadyCallable>("TirReadyCallable", fields =>
    functionFields<TirFormal, Block<TypedPhase>, TirReadyCallable>(fields.syntaxHeader(read.work_Origin, read.work_TextRange),
      read.work_L_ParameterDeclaration_, value => syntaxReference("$Block", value))
      .finish());
  const work_ConstructorDeclaration: (value: ConstructorDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ConstructorDeclaration<TypedPhase>>("ConstructorDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("typeParameters", value => nullableWork(value.typeParameters, actual => read.work_L_TypeParameterDeclaration_.write(actual)))
    .field("parameters", value => read.work_L_ParameterDeclaration_.write(value.parameters))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("fullSignature", value => nullableWork(value.fullSignature, actual => syntaxReference("$TypeNode", actual)))
    .field("asteriskToken", value => nullableWork(value.asteriskToken, actual => syntaxReference("$AsteriskToken", actual)))
    .field("body", value => nullableWork(value.body, actual => syntaxReference("$BlockOrExpression", actual)))
    .field("tsonic", value => read.work_TypedCallable.write(value.tsonic))
    .finish());
  const work_GetAccessorDeclaration: (value: GetAccessorDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<GetAccessorDeclaration<TypedPhase>>("GetAccessorDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("name", value => syntaxReference("$PropertyName", value.name))
    .field("postfixToken", value => nullableWork(value.postfixToken, actual => syntaxReference("$PostfixToken", actual)))
    .field("typeParameters", value => nullableWork(value.typeParameters, actual => read.work_L_TypeParameterDeclaration_.write(actual)))
    .field("parameters", value => read.work_L_ParameterDeclaration_.write(value.parameters))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("fullSignature", value => nullableWork(value.fullSignature, actual => syntaxReference("$TypeNode", actual)))
    .field("asteriskToken", value => nullableWork(value.asteriskToken, actual => syntaxReference("$AsteriskToken", actual)))
    .field("body", value => nullableWork(value.body, actual => syntaxReference("$BlockOrExpression", actual)))
    .field("tsonic", value => read.work_TypedCallable.write(value.tsonic))
    .finish());
  const work_SetAccessorDeclaration: (value: SetAccessorDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<SetAccessorDeclaration<TypedPhase>>("SetAccessorDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("name", value => syntaxReference("$PropertyName", value.name))
    .field("postfixToken", value => nullableWork(value.postfixToken, actual => syntaxReference("$PostfixToken", actual)))
    .field("typeParameters", value => nullableWork(value.typeParameters, actual => read.work_L_TypeParameterDeclaration_.write(actual)))
    .field("parameters", value => read.work_L_ParameterDeclaration_.write(value.parameters))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("fullSignature", value => nullableWork(value.fullSignature, actual => syntaxReference("$TypeNode", actual)))
    .field("asteriskToken", value => nullableWork(value.asteriskToken, actual => syntaxReference("$AsteriskToken", actual)))
    .field("body", value => nullableWork(value.body, actual => syntaxReference("$BlockOrExpression", actual)))
    .field("tsonic", value => read.work_TypedCallable.write(value.tsonic))
    .finish());
  const work_MethodDeclaration: (value: MethodDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<MethodDeclaration<TypedPhase>>("MethodDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("name", value => syntaxReference("$PropertyName", value.name))
    .field("postfixToken", value => nullableWork(value.postfixToken, actual => syntaxReference("$PostfixToken", actual)))
    .field("typeParameters", value => nullableWork(value.typeParameters, actual => read.work_L_TypeParameterDeclaration_.write(actual)))
    .field("parameters", value => read.work_L_ParameterDeclaration_.write(value.parameters))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("fullSignature", value => nullableWork(value.fullSignature, actual => syntaxReference("$TypeNode", actual)))
    .field("asteriskToken", value => nullableWork(value.asteriskToken, actual => syntaxReference("$AsteriskToken", actual)))
    .field("body", value => nullableWork(value.body, actual => syntaxReference("$BlockOrExpression", actual)))
    .field("tsonic", value => read.work_TypedCallable.write(value.tsonic))
    .finish());
  const work_ClassStaticBlockDeclaration: (value: ClassStaticBlockDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ClassStaticBlockDeclaration<TypedPhase>>("ClassStaticBlockDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("body", value => syntaxReference("$Block", value.body))
    .field("tsonic", value => read.work_TypedStaticBlock.write(value.tsonic))
    .finish());
  const work_ArrowFunction: (value: ArrowFunction<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ArrowFunction<TypedPhase>>("ArrowFunction", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("typeParameters", value => nullableWork(value.typeParameters, actual => read.work_L_TypeParameterDeclaration_.write(actual)))
    .field("parameters", value => read.work_L_ParameterDeclaration_.write(value.parameters))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("fullSignature", value => nullableWork(value.fullSignature, actual => syntaxReference("$TypeNode", actual)))
    .field("asteriskToken", value => nullableWork(value.asteriskToken, actual => syntaxReference("$AsteriskToken", actual)))
    .field("body", value => nullableWork(value.body, actual => syntaxReference("$BlockOrExpression", actual)))
    .field("equalsGreaterThanToken", value => syntaxReference("$EqualsGreaterThanToken", value.equalsGreaterThanToken))
    .field("tsonic", value => read.work_TypedClosure.write(value.tsonic))
    .finish());
  const work_FunctionExpression: (value: FunctionExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<FunctionExpression<TypedPhase>>("FunctionExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("typeParameters", value => nullableWork(value.typeParameters, actual => read.work_L_TypeParameterDeclaration_.write(actual)))
    .field("parameters", value => read.work_L_ParameterDeclaration_.write(value.parameters))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("fullSignature", value => nullableWork(value.fullSignature, actual => syntaxReference("$TypeNode", actual)))
    .field("asteriskToken", value => nullableWork(value.asteriskToken, actual => syntaxReference("$AsteriskToken", actual)))
    .field("body", value => nullableWork(value.body, actual => syntaxReference("$BlockOrExpression", actual)))
    .field("name", value => nullableWork(value.name, actual => syntaxReference("$Identifier", actual)))
    .field("tsonic", value => read.work_TypedClosure.write(value.tsonic))
    .finish());
  const sourceFields = <Item, Value extends SourceFileHeader<TypedPhase> & { readonly statements: NodeList<Item> }>(
    fields: TirSyntaxFields<Value>, statements: TirRecordVisitPlan<NodeList<Item>>,
  ) => fields
    .field("statements", value => statements.write(value.statements))
    .field("endOfFileToken", value => syntaxReference("$EndOfFile", value.endOfFileToken))
    .field("languageVariant", value => scalarWork("LanguageVariant", value.languageVariant))
    .field("scriptKind", value => scalarWork("ScriptKind", value.scriptKind))
    .field("commentDirectives", value => sequenceWork("[CommentDirective]", value.commentDirectives, actual => read.work_CommentDirective.write(actual)))
    .field("pragmas", value => sequenceWork("[Pragma]", value.pragmas, actual => read.work_Pragma.write(actual)))
    .field("checkJsDirective", value => nullableWork(value.checkJsDirective, actual => read.work_CheckJsDirective.write(actual)))
    .field("tsonic", value => read.work_TypedSourceFile.write(value.tsonic));
  const work_SourceFile = defineSyntaxRecord<SourceFile<TypedPhase>>("SourceFile", value => value.kind, value => value, null,
    fields => sourceFields<Statement<TypedPhase>, SourceFile<TypedPhase>>(fields.syntaxHeader(read.work_Origin, read.work_TextRange), read.work_L_Statement_)
      .finish());
  const work_TirModuleRoot = kernel.defineRoleRecord<TirModuleRoot>("TirModuleRoot", fields =>
    sourceFields<TirModuleStatement, TirModuleRoot>(fields.syntaxHeader(read.work_Origin, read.work_TextRange), chapterStatements)
      .finish());
  const work_TirResolution: TirRecordVisitPlan<TirResolution> = unionRecord<TirResolution>((value: TirResolution): TirTypedRecordWork => {
    switch (value.kind) {
      case "intrinsic-value": return intrinsicValue.write(value);
      case "local": return work_TirResolution_local.write(value);
      case "definition": return work_TirResolution_definition.write(value);
      case "static": return staticResolution.write(value);
      case "enum-member": return enumResolution.write(value);
      case "initializer-constant": return initializerResolution.write(value);
      case "layout-descriptor": return layoutReference.write(value);
      case "module": return work_TirResolution_module.write(value);
      case "error": return work_TirResolution_error.write(value);
    }
  });
  const work_TirArgument: TirRecordVisitPlan<TirArgument> = unionRecord<TirArgument>((value: TirArgument): TirTypedRecordWork => {
    switch (value.kind) {
      case "provided": return work_TirArgument_provided.write(value);
      case "omitted": return work_TirArgument_omitted.write(value);
      case "rest": return work_TirArgument_rest.write(value);
    }
  });
  const work_OmissionValue: TirRecordVisitPlan<(TirArgument & { readonly kind: "omitted" })["value"]> = unionRecord<(TirArgument & { readonly kind: "omitted" })["value"]>((value: (TirArgument & { readonly kind: "omitted" })["value"]): TirTypedRecordWork => {
    switch (value.kind) {
      case "absence": return work_OmissionValue_absence.write(value);
      case "initializer": return work_OmissionValue_initializer.write(value);
      case "empty-rest": return work_OmissionValue_empty_rest.write(value);
    }
  });
  const work_TirRestPart: TirRecordVisitPlan<TirRestPart> = unionRecord<TirRestPart>((value: TirRestPart): TirTypedRecordWork => {
    switch (value.kind) {
      case "value": return work_TirRestPart_value.write(value);
      case "spread": return work_TirRestPart_spread.write(value);
    }
  });
  const work_TirSelection: TirRecordVisitPlan<TirSelection> = unionRecord<TirSelection>((value: TirSelection): TirTypedRecordWork => {
    switch (value.kind) {
      case "conditional": return work_TirSelection_conditional.write(value);
      case "and": return work_TirSelection_and.write(value);
      case "or": return work_TirSelection_or.write(value);
      case "coalesce": return work_TirSelection_coalesce.write(value);
    }
  });
  const work_TirDemand: TirRecordVisitPlan<TirDemand> = unionRecord<TirDemand>((value: TirDemand): TirTypedRecordWork => {
    switch (value.kind) {
      case "always": return work_TirDemand_always.write(value);
      case "selected": return work_TirDemand_selected.write(value);
      case "never": return work_TirDemand_never.write(value);
    }
  });
  const work_ConversionDecision: TirRecordVisitPlan<ConversionDecision> = unionRecord<ConversionDecision>((value: ConversionDecision): TirTypedRecordWork => {
    switch (value.kind) {
      case "identity": return work_ConversionDecision_identity.write(value);
      case "convert": return work_ConversionDecision_convert.write(value);
      case "backed-convert": return work_ConversionDecision_backed_convert.write(value);
      case "deferred": return work_ConversionDecision_deferred.write(value);
    }
  });
  const work_TargetAccess: TirRecordVisitPlan<TargetAccess> = unionRecord<TargetAccess>((value: TargetAccess): TirTypedRecordWork => {
    switch (value.kind) {
      case "write": return work_TargetAccess_write.write(value);
      case "read-write": return work_TargetAccess_read_write.write(value);
    }
  });
  const work_O_TypedOperation__decided: TirRecordVisitPlan<RuleOutcome<TypedOperation> & { readonly kind: "decided" }> = defineRecord<RuleOutcome<TypedOperation> & { readonly kind: "decided" }>("O<TypedOperation>", "decided", null, null, fields => fields
    .field("decision", value => read.work_TypedOperation.write(value.decision))
    .finish());
  const work_O_TypedOperation__deferred: TirRecordVisitPlan<RuleOutcome<TypedOperation> & { readonly kind: "deferred" }> = defineRecord<RuleOutcome<TypedOperation> & { readonly kind: "deferred" }>("O<TypedOperation>", "deferred", null, null, fields => fields
    .field("deferred", value => read.work_DeferredDecision.write(value.deferred))
    .finish());
  const work_O_TypedOperation_: TirRecordVisitPlan<RuleOutcome<TypedOperation>> = unionRecord<RuleOutcome<TypedOperation>>((value: RuleOutcome<TypedOperation>): TirTypedRecordWork => {
    switch (value.kind) {
      case "decided": return work_O_TypedOperation__decided.write(value);
      case "deferred": return work_O_TypedOperation__deferred.write(value);
    }
  });
  const work_O_MemberSelection__decided: TirRecordVisitPlan<RuleOutcome<MemberSelection> & { readonly kind: "decided" }> = defineRecord<RuleOutcome<MemberSelection> & { readonly kind: "decided" }>("O<MemberSelection>", "decided", null, null, fields => fields
    .field("decision", value => work_MemberSelection.write(value.decision))
    .finish());
  const work_O_MemberSelection__deferred: TirRecordVisitPlan<RuleOutcome<MemberSelection> & { readonly kind: "deferred" }> = defineRecord<RuleOutcome<MemberSelection> & { readonly kind: "deferred" }>("O<MemberSelection>", "deferred", null, null, fields => fields
    .field("deferred", value => read.work_DeferredDecision.write(value.deferred))
    .finish());
  const work_O_MemberSelection_: TirRecordVisitPlan<RuleOutcome<MemberSelection>> = unionRecord<RuleOutcome<MemberSelection>>((value: RuleOutcome<MemberSelection>): TirTypedRecordWork => {
    switch (value.kind) {
      case "decided": return work_O_MemberSelection__decided.write(value);
      case "deferred": return work_O_MemberSelection__deferred.write(value);
    }
  });
  const work_O_TirApplication__decided: TirRecordVisitPlan<RuleOutcome<TirApplication> & { readonly kind: "decided" }> = defineRecord<RuleOutcome<TirApplication> & { readonly kind: "decided" }>("O<TirApplication>", "decided", null, null, fields => fields
    .field("decision", value => work_TirApplication.write(value.decision))
    .finish());
  const work_O_TirApplication__deferred: TirRecordVisitPlan<RuleOutcome<TirApplication> & { readonly kind: "deferred" }> = defineRecord<RuleOutcome<TirApplication> & { readonly kind: "deferred" }>("O<TirApplication>", "deferred", null, null, fields => fields
    .field("deferred", value => read.work_DeferredDecision.write(value.deferred))
    .finish());
  const work_O_TirApplication_: TirRecordVisitPlan<RuleOutcome<TirApplication>> = unionRecord<RuleOutcome<TirApplication>>((value: RuleOutcome<TirApplication>): TirTypedRecordWork => {
    switch (value.kind) {
      case "decided": return work_O_TirApplication__decided.write(value);
      case "deferred": return work_O_TirApplication__deferred.write(value);
    }
  });
  const work_O_TirProtocol__decided: TirRecordVisitPlan<RuleOutcome<TirProtocol> & { readonly kind: "decided" }> = defineRecord<RuleOutcome<TirProtocol> & { readonly kind: "decided" }>("O<TirProtocol>", "decided", null, null, fields => fields
    .field("decision", value => work_TirProtocol.write(value.decision))
    .finish());
  const work_O_TirProtocol__deferred: TirRecordVisitPlan<RuleOutcome<TirProtocol> & { readonly kind: "deferred" }> = defineRecord<RuleOutcome<TirProtocol> & { readonly kind: "deferred" }>("O<TirProtocol>", "deferred", null, null, fields => fields
    .field("deferred", value => read.work_DeferredDecision.write(value.deferred))
    .finish());
  const work_O_TirProtocol_: TirRecordVisitPlan<RuleOutcome<TirProtocol>> = unionRecord<RuleOutcome<TirProtocol>>((value: RuleOutcome<TirProtocol>): TirTypedRecordWork => {
    switch (value.kind) {
      case "decided": return work_O_TirProtocol__decided.write(value);
      case "deferred": return work_O_TirProtocol__deferred.write(value);
    }
  });
  const work_O_ApplicationDecision__decided: TirRecordVisitPlan<RuleOutcome<ApplicationDecision> & { readonly kind: "decided" }> = defineRecord<RuleOutcome<ApplicationDecision> & { readonly kind: "decided" }>("O<ApplicationDecision>", "decided", null, null, fields => fields
    .field("decision", value => read.work_ApplicationDecision.write(value.decision))
    .finish());
  const work_O_ApplicationDecision__deferred: TirRecordVisitPlan<RuleOutcome<ApplicationDecision> & { readonly kind: "deferred" }> = defineRecord<RuleOutcome<ApplicationDecision> & { readonly kind: "deferred" }>("O<ApplicationDecision>", "deferred", null, null, fields => fields
    .field("deferred", value => read.work_DeferredDecision.write(value.deferred))
    .finish());
  const work_O_ApplicationDecision_: TirRecordVisitPlan<RuleOutcome<ApplicationDecision>> = unionRecord<RuleOutcome<ApplicationDecision>>((value: RuleOutcome<ApplicationDecision>): TirTypedRecordWork => {
    switch (value.kind) {
      case "decided": return work_O_ApplicationDecision__decided.write(value);
      case "deferred": return work_O_ApplicationDecision__deferred.write(value);
    }
  });
  return { enumResolution, work_TirDefaultInitializer, work_TirModuleRoot, work_TirReadyCallable, work_TirBody, work_TirLocal, work_TirResolution_local, work_TirResolution_definition, work_TirResolution_module, work_TirResolution_error, work_ResolvedCallee, work_MemberSelection, work_TirArgument_provided, work_TirArgument_omitted, work_TirArgument_rest, work_OmissionValue_absence, work_OmissionValue_initializer, work_OmissionValue_empty_rest, work_TirRestPart_value, work_TirRestPart_spread, work_TirApplication, work_TirProtocolStep, work_TirProtocol, work_TirSelection_conditional, work_TirSelection_and, work_TirSelection_or, work_TirSelection_coalesce, work_TirDemand_always, work_TirDemand_selected, work_TirDemand_never, work_ConversionDecision_identity, work_ConversionDecision_convert, work_ConversionDecision_deferred, work_TargetAccess_write, work_TargetAccess_read_write, work_Block, work_FunctionDeclaration, work_ConstructorDeclaration, work_GetAccessorDeclaration, work_SetAccessorDeclaration, work_MethodDeclaration, work_ClassStaticBlockDeclaration, work_ArrowFunction, work_FunctionExpression, work_SourceFile, work_TirResolution, work_TirArgument, work_OmissionValue, work_TirRestPart, work_TirSelection, work_TirDemand, work_ConversionDecision, work_TargetAccess, work_O_TypedOperation__decided, work_O_TypedOperation__deferred, work_O_TypedOperation_, work_O_MemberSelection__decided, work_O_MemberSelection__deferred, work_O_MemberSelection_, work_O_TirApplication__decided, work_O_TirApplication__deferred, work_O_TirApplication_, work_O_TirProtocol__decided, work_O_TirProtocol__deferred, work_O_TirProtocol_, work_O_ApplicationDecision__decided, work_O_ApplicationDecision__deferred, work_O_ApplicationDecision_ };
};
