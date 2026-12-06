import type { BodyId, DefId, ItemNodeRef, KeyData, LocalId, LocalRef, ModuleId, NodeId, NodeRef, Origin, SigId, SourceNodeRef, TyId } from "../ids/contract.js";
import type { Diagnostic, TextParseResult, Violation } from "../diag/contract.js";
import type { ArtifactBindings, BindingScope, BindingVector, BodyEntrySelection, BodyInstance, ExactRational, MemberInventory, MemberKey, NominalDefinition, PassingMode, Signature, TypeComponent, TypeExpansionLimits, TypeEvidence, TypeInterner, TypeParameter, TypeTable, TypeTransform } from "../ir-types/contract.js";
import type { Block, CapturedFact, CheckedPhase, CheckedUnopenedDeclaration, DeclarationTarget, DefaultInitializerOwner, Expression, FunctionDeclaration, FunctionDeclarationHeader, HirAttribute, HirBindingViews, HirBody, HirCallableEndpoint, HirLexicalScope, HirModule, HirNode, ImportTarget, IntrinsicValueResolution, NodeList, NonFunctionStatement, ParameterDeclaration, Phase, SourceFile, SourceFileHeader, SyntaxNode } from "../ir-hir/contract.js";
import type { AppliedAccessorSelection, ApplicationDecision, ApplicationSelection, BodyCaptureRow, ClosureDecision, ConstructionPartDecision, DeferredDecision, EmbeddingDecision, FlowRole, IndexDecision, InferenceDeclaration, MemberDecision, OperationDecision, OperationIdentity, PlacedSignature, RefinementDecision, RuleOutcome } from "../ir-infer/contract.js";
import type { ClassConstructionDecision, InferenceNativeFacts, IteratorDecision, NativeArrayConstructionPart, ParameterMapping } from "../ir-infer/contract.js";
import type { ArrowFunction, CheckedClassCallQualifier, CheckedLayoutAlias, ClassFieldPlacement, HirIteratorResultArm, LayoutCallRole, ObjectLiteralExpression, ParameterPropertyPlacement, TextRange, VariableDeclaration } from "../ir-hir/contract.js";

export interface TypedOperation {
  readonly decision: OperationDecision;
  readonly permissionScope: NodeId | null;
}

export interface TirSelectedArguments {
  readonly signature: SigId;
  readonly parameters: readonly ParameterMapping[];
  readonly arguments: readonly TirArgument[];
}

export type CallArgumentOperation = (selected: TirSelectedArguments, invocation: NodeRef, parameter: number) => TypedOperation | null;
export type TupleArrayElementOperation = (part: NativeArrayConstructionPart, from: TyId, to: TyId) => TypedOperation | null;

export interface TypedCase {
  readonly operation: RuleOutcome<TypedOperation>;
}

export interface TirEnumResolution {
  readonly kind: "enum-member";
  readonly declaration: ItemNodeRef;
  readonly bindings: ArtifactBindings;
  readonly aliases: readonly SourceNodeRef[];
}

export interface TirLayoutReference {
  readonly kind: "layout-descriptor";
  readonly descriptor: SourceNodeRef;
}

export interface TirInitializerResolution {
  readonly kind: "initializer-constant";
  readonly declaration: ItemNodeRef;
  readonly aliases: readonly SourceNodeRef[];
  readonly initializer: BodyInstance;
}

export type TirResolution =
  | { readonly kind: "local"; readonly local: LocalRef }
  | IntrinsicValueResolution
  | { readonly kind: "definition"; readonly definition: DefId; readonly aliases: readonly SourceNodeRef[] }
  | { readonly kind: "static"; readonly declaration: ItemNodeRef; readonly aliases: readonly SourceNodeRef[] }
  | TirEnumResolution
  | TirInitializerResolution
  | TirLayoutReference
  | { readonly kind: "module"; readonly target: ImportTarget }
  | { readonly kind: "error"; readonly diagnostic: number };

// The captured locals of an activated callee are the rows of its activation body; a call site states no list of its own.
interface ResolvedCalleeEndpoints {
  readonly decision: ApplicationDecision;
  readonly activation: BodyInstance | null;
}
export interface ForwardedCallee extends ResolvedCalleeEndpoints {
  readonly activation: BodyInstance;
  readonly forwarding: ForwardedFormalResult;
}
export type SameForwardedFormalResult = (left: ForwardedFormalResult, right: ForwardedFormalResult) => boolean;
export type ResolvedCallee = (ResolvedCalleeEndpoints & { readonly forwarding?: never }) | ForwardedCallee;

export interface TirIndirectCallee {
  readonly decision: ApplicationDecision;
  readonly operand: NodeId;
}

export interface TirAccessorApplication {
  readonly signature: SigId;
  readonly bindings: BindingVector;
}

export interface TirVirtualCallee {
  readonly decision: ApplicationDecision;
  readonly receiver: NodeId;
  readonly carrier: TyId;
}

export interface MemberSelection {
  readonly decision: MemberDecision;
  readonly getter: TirAccessorApplication | null;
  readonly setter: TirAccessorApplication | null;
}

export type TirArgument =
  | { readonly kind: "provided"; readonly parameter: number; readonly expression: NodeId }
  | { readonly kind: "omitted"; readonly parameter: number;
      readonly value: { readonly kind: "absence" } | { readonly kind: "initializer"; readonly instance: BodyInstance }
        | { readonly kind: "empty-rest" } }
  | { readonly kind: "rest"; readonly parameter: number; readonly parts: readonly TirRestPart[] };

export type TirRestPart =
  | { readonly kind: "value"; readonly expression: NodeId }
  | { readonly kind: "spread"; readonly expression: NodeId; readonly tuple: readonly TyId[] | null };

export interface TirOrdinaryApplication {
  readonly callee: ResolvedCallee;
  readonly receiver: CheckedClassCallQualifier | { readonly kind: "bound"; readonly node: NodeId; readonly carrier: TyId } | null;
  readonly arguments: readonly TirArgument[];
}

export interface TirVirtualApplication {
  readonly kind: "virtual";
  readonly callee: TirVirtualCallee;
  readonly arguments: readonly TirArgument[];
}

export interface TirIndirectApplication {
  readonly kind: "indirect";
  readonly callee: TirIndirectCallee;
  readonly arguments: readonly TirArgument[];
}

export type TirApplication = TirOrdinaryApplication | TirVirtualApplication | TirIndirectApplication;

export type TirClassConstructionStep =
  | { readonly kind: "initialize-field"; readonly declaration: ItemNodeRef; readonly initializer: BodyInstance }
  | { readonly kind: "invoke-constructor"; readonly execution: BodyEntrySelection };

export interface TirClassConstruction {
  readonly decision: ClassConstructionDecision;
  readonly receiver: TirClassReceiver;
  readonly arguments: readonly TirArgument[];
  readonly steps: readonly TirClassConstructionStep[];
}

export type ClassConstructionOf = (node: TirSyntaxOccurrence | undefined) => TirClassConstruction | null;

export interface ConstructionPlacementRead<Stop extends object> {
  readonly nodeOf: (reference: SourceNodeRef) => HirNode | null;
  readonly admit: (work: number) => Stop | null;
  readonly field: (owner: DefId, node: NodeId, initializer: BodyId, root: Expression<CheckedPhase>, bindings: BindingVector | null) => Stop | false | null;
  readonly constructorBody: (owner: DefId, body: BodyId, root: Block<CheckedPhase>, bindings: BindingVector) => Stop | false | null;
}

export type VisitConstructionPlacements = <Stop extends object>(decision: ClassConstructionDecision, enclosing: ItemNodeRef | null,
  read: ConstructionPlacementRead<Stop>,
) => Stop | false | null;

export interface TirProtocolStep {
  readonly role: "acquire" | "next" | "done" | "value" | "finish" | "fail" | "await" | "dispose" | "completion";
  readonly operation: TypedOperation;
  readonly callee: ResolvedCallee | null;
}

export interface TirProtocol {
  readonly kind: "iterate" | "spread" | "await" | "yield" | "delegate" | "dispose";
  readonly asynchronous: boolean;
  readonly steps: readonly TirProtocolStep[];
  readonly value: TyId;
  readonly completion: TyId;
  readonly sent: TyId | null;
  readonly thrown: TyId;
}

export type TirSelection =
  | { readonly kind: "conditional"; readonly control: NodeId; readonly whenTrue: NodeId; readonly whenFalse: NodeId;
      readonly disposition: "true" | "false" | "dynamic" }
  | { readonly kind: "and" | "or" | "coalesce"; readonly control: NodeId; readonly right: NodeId;
      readonly disposition: "left" | "right" | "dynamic" };

export type TirDemand =
  | { readonly kind: "always" }
  | { readonly kind: "selected"; readonly control: NodeId; readonly when: "true" | "false" | "present" | "absent" }
  | { readonly kind: "never"; readonly control: NodeId };

// A conversion states its embedding once. The identity conversion carries it in its operation identity, as a standalone
// conversion operation does. A conversion carried out by a core or library operation has no such identity, and its embedding
// stands beside the operation. Whether the embedding requires a check and how the operation executes are separate facts.
export type ConversionIdentity = OperationIdentity & { readonly kind: "conversion" };
export type BackedConversionIdentity = OperationIdentity & { readonly kind: "library" | "core" };

export type TypedOperationOf<Identity extends OperationIdentity> =
  TypedOperation & { readonly decision: OperationDecision & { readonly operation: Identity } };

export type CompletedConversionDecision =
  | { readonly kind: "identity" }
  | { readonly kind: "convert"; readonly role: FlowRole; readonly operation: TypedOperationOf<ConversionIdentity> }
  | { readonly kind: "backed-convert"; readonly role: FlowRole; readonly embedding: EmbeddingDecision;
      readonly operation: TypedOperationOf<BackedConversionIdentity> };

export type ConversionDecision = CompletedConversionDecision
  | { readonly kind: "deferred"; readonly deferred: DeferredDecision };

export interface TypedValue {
  readonly type: TyId;
  readonly convertedType: TyId;
  readonly conversion: ConversionDecision;
  readonly narrowing: RefinementDecision | null;
  readonly evidenceIndex: number | null;
  readonly demand: TirDemand;
}

export interface DeclarationNameExpression {
  readonly role: "declaration-name-expression";
}

export type TypedValueOccurrence = TypedValue | DeclarationNameExpression;

export type TypedName =
  | DeclarationNameExpression
  | (TypedValue & { readonly role: "value"; readonly resolution: TirResolution })
  | (TypedValue & { readonly role: "shorthand-value"; readonly key: MemberKey; readonly resolution: TirResolution })
  | { readonly role: "assignment-target"; readonly resolution: TirResolution; readonly access: TargetAccess }
  | { readonly role: "declaration-name"; readonly declaration: DeclarationTarget; readonly storage: TyId | null }
  | { readonly role: "enum-qualifier"; readonly nominal: DefId }
  | { readonly role: "binding-name"; readonly binding: SourceNodeRef }
  | { readonly role: "property-name"; readonly key: MemberKey }
  | { readonly role: "type-name"; readonly type: TyId; readonly declarations: readonly DefId[] }
  | { readonly role: "label"; readonly target: NodeRef }
  | { readonly role: "private-name"; readonly declaration: DefId };

export type TypedPropertyKey =
  | { readonly kind: "declaration"; readonly key: CapturedFact<MemberKey> }
  | { readonly kind: "constant"; readonly key: MemberKey }
  | { readonly kind: "computed"; readonly type: TyId };

export type TypedString =
  | DeclarationNameExpression
  | (TypedValue & { readonly role: "value"; readonly value: string })
  | { readonly role: "property-name"; readonly key: MemberKey }
  | { readonly role: "declaration-name"; readonly declaration: DeclarationTarget }
  | { readonly role: "type-literal"; readonly type: TyId }
  | { readonly role: "module-specifier"; readonly target: ImportTarget }
  | { readonly role: "export-name"; readonly binding: SourceNodeRef }
  | { readonly role: "attribute-value"; readonly value: string };

export type TypedNumber =
  | DeclarationNameExpression
  | (TypedValue & { readonly role: "value"; readonly value: ExactRational })
  | { readonly role: "property-name"; readonly key: MemberKey }
  | { readonly role: "declaration-name"; readonly declaration: DeclarationTarget }
  | { readonly role: "type-literal"; readonly type: TyId };

export type TypedBigInt =
  | (TypedValue & { readonly role: "value"; readonly value: bigint })
  | { readonly role: "property-name"; readonly key: MemberKey }
  | { readonly role: "declaration-name"; readonly declaration: DeclarationTarget }
  | { readonly role: "type-literal"; readonly type: TyId };

export type TypedKeyword =
  | (TypedValue & { readonly role: "value" })
  | (TypedValue & { readonly role: "receiver"; readonly owner: DefId })
  | (TypedValue & { readonly role: "super"; readonly owner: DefId; readonly base: TyId })
  | { readonly role: "type-literal"; readonly type: TyId };

export type TypedBinary =
  | (TypedValue & { readonly role: "arithmetic"; readonly operation: RuleOutcome<TypedOperation> })
  | (TypedValue & { readonly role: "comparison"; readonly operation: RuleOutcome<TypedOperation> })
  | (TypedValue & { readonly role: "short-circuit"; readonly selection: TirSelection })
  | (TypedValue & { readonly role: "assignment"; readonly storage: TyId;
      readonly calculation: RuleOutcome<TypedOperation> | null; readonly selection: TirSelection | null })
  | (TypedValue & { readonly role: "sequence" });

export interface TypedUnary extends TypedValue {
  readonly operation: RuleOutcome<TypedOperation>;
}

export type TypedPrefix =
  | (TypedValue & { readonly role: "value"; readonly operation: RuleOutcome<TypedOperation> })
  | (TypedValue & { readonly role: "update"; readonly storage: TyId; readonly operation: RuleOutcome<TypedOperation> })
  | { readonly role: "type-literal"; readonly type: TyId };

export interface TypedUpdate extends TypedValue {
  readonly storage: TyId;
  readonly operation: RuleOutcome<TypedOperation>;
}

export interface TypedConditional extends TypedValue {
  readonly selection: TirSelection;
}

export type TargetAccess =
  | { readonly kind: "write"; readonly storage: TyId }
  | { readonly kind: "read-write"; readonly storage: TyId; readonly read: TyId;
      readonly narrowing: RefinementDecision | null; readonly evidenceIndex: number | null };

export type TypedMember =
  | DeclarationNameExpression
  | (TypedValue & { readonly role: "value"; readonly selection: RuleOutcome<MemberSelection> })
  | (TypedValue & { readonly role: "intrinsic-symbol" })
  | (TypedValue & { readonly role: "enum-member"; readonly resolution: TirEnumResolution })
  | (TypedValue & { readonly role: "array-extent"; readonly operation: RuleOutcome<TypedOperation> })
  | (TypedValue & { readonly role: "string-extent"; readonly operation: RuleOutcome<TypedOperation> })
  | { readonly role: "assignment-target"; readonly selection: RuleOutcome<MemberSelection>; readonly access: TargetAccess };

export type TypedIndex =
  | (TypedValue & { readonly role: "value"; readonly index: IndexDecision })
  | { readonly role: "assignment-target"; readonly index: IndexDecision; readonly access: TargetAccess };

export type TypedElement = TypedMember | TypedIndex;

interface SelectedApplication extends TypedValue {
  readonly application: RuleOutcome<TirApplication>;
}

export interface TypedApplication extends SelectedApplication {
  readonly operation: RuleOutcome<TypedOperation> | null;
}

export interface TypedLayoutApplication extends SelectedApplication {
  readonly layout: LayoutCallRole;
}

export interface TypedClassConstruction extends TypedValue {
  readonly classConstruction: TirClassConstruction;
}

export type TypedCall = TypedApplication | TypedLayoutApplication | TypedClassConstruction | DeclarationNameExpression;

export interface TirLayoutOperand {
  readonly source: NodeRef;
  readonly root: Expression<TypedPhase>;
}

export interface TirLayoutArguments {
  readonly kind: "layout-quote";
  readonly loc: TextRange;
  readonly descriptor: ObjectLiteralExpression<CheckedPhase>;
  readonly operands: readonly TirLayoutOperand[];
}

export interface TirFieldOffsetArguments {
  readonly kind: "field-offset-quote";
  readonly loc: TextRange;
  readonly layout: Expression<TypedPhase>;
  readonly selector: ArrowFunction<CheckedPhase>;
}

export type TirCallArguments = NodeList<Expression<TypedPhase>> | TirLayoutArguments | TirFieldOffsetArguments;

export type LayoutBindingOf = (initializer: Expression<TypedPhase> | null) => TypedLayoutApplication | TirLayoutReference | null;
export type LayoutObservationOf = (node: TirSyntaxOccurrence) => TypedLayoutApplication | null;
export type RawValueTypeOf = (payload: TypedValue) => TyId;

export interface TypedProtocolValue extends TypedValue {
  readonly protocol: RuleOutcome<TirProtocol>;
}

export type TypedSpread = TypedProtocolValue
  | { readonly role: "finite-call-argument" }
  | { readonly role: "native-array-range" };

export interface TypedObjectSpread {
  readonly construction: RuleOutcome<TypedOperation>;
}

export type TypedConstruction =
  | (TypedValue & { readonly role: "value"; readonly construction: RuleOutcome<TypedOperation> })
  | { readonly role: "assignment-pattern"; readonly storage: TyId; readonly parts: readonly ConstructionPartDecision[] };

export interface TypedTemplate extends TypedValue {
  readonly operation: RuleOutcome<TypedOperation>;
}

export type TypedInstantiation =
  | (TypedValue & { readonly role: "value"; readonly bindings: BindingVector; readonly application: RuleOutcome<ApplicationDecision> | null })
  | { readonly role: "heritage"; readonly type: TyId; readonly bindings: BindingVector; readonly declarations: readonly DefId[] };

export interface TypedProperty {
  readonly key: MemberKey;
  readonly member: RuleOutcome<MemberSelection>;
}

export interface TypedShorthand {
  readonly key: MemberKey;
  readonly member: RuleOutcome<MemberSelection>;
}

export interface TypedOmission {
  readonly storage: TyId;
}

export type TypedIteration =
  | { readonly role: "protocol"; readonly protocol: RuleOutcome<TirProtocol> }
  | { readonly role: "iterator"; readonly calls: IteratorDecision; readonly results: readonly HirIteratorResultArm[];
      readonly storage: TyId; readonly conversion: ConversionDecision }
  | { readonly role: "indexed"; readonly index: IndexDecision; readonly advance: TypedOperation; readonly storage: TyId;
      readonly conversion: ConversionDecision };

export interface TypedControlTransfer {
  readonly target: NodeRef;
}

export interface TypedDecorator {
  readonly application: RuleOutcome<TirApplication>;
}

export interface TypedBinding {
  readonly declaration: DeclarationTarget;
  readonly storage: TyId;
  readonly initializer: BodyId | null;
}

export interface TypedPatternVariable {
  readonly role: "destructuring";
}

export type TypedBindingElement =
  | (TypedBinding & { readonly role: "binding" })
  | (TypedBinding & { readonly role: "field-binding"; readonly field: MemberSelection; readonly present: TyId | null })
  | { readonly role: "hole" }
  | { readonly role: "pattern" };

export interface TypedBindingPattern {
  readonly storage: TyId;
}

export interface TypedParameter {
  readonly declaration: DefId;
  readonly local: LocalRef | null;
  readonly storage: TyId;
  readonly passing: PassingMode | null;
  readonly initializer: BodyId | null;
  readonly role: "required" | "optional" | "default" | "rest" | "this";
  readonly receiverField?: ParameterPropertyPlacement;
}

export type TypedVariableList =
  | { readonly role: "ordinary" }
  | { readonly role: "using"; readonly asynchronous: boolean; readonly protocols: readonly RuleOutcome<TirProtocol>[] };

export interface TypedBodyTemplate {
  readonly body: BodyId;
  readonly lexicalBindings: BindingVector;
  readonly dependence: "parametric" | "binding-dependent";
}

export interface TypedCallable {
  readonly definition: DefId;
  readonly parameters: readonly TypeParameter[];
  readonly signatures: readonly HirCallableEndpoint[];
  readonly template: TypedBodyTemplate | null;
  readonly attributes: readonly HirAttribute[];
}

// The captured locals of a closure are named by its outcome: the rows of the decision, or the saved evidence of the
// deferred closure rule. The typed closure states no list of its own.
export interface TypedClosure extends TypedValue {
  readonly callable: TypedCallable;
  readonly closure: RuleOutcome<ClosureDecision>;
}

export interface TypedClass {
  readonly definition: DefId;
  readonly parameters: readonly TypeParameter[];
  readonly type: TyId;
  readonly heritage: readonly TyId[];
  readonly members: readonly DefId[];
  readonly attributes: readonly HirAttribute[];
}

export interface TypedClassValue extends TypedValue {
  readonly declaration: TypedClass;
}

export interface TypedHeritage {
  readonly types: readonly TyId[];
}

export interface TypedInterface {
  readonly definition: DefId;
  readonly parameters: readonly TypeParameter[];
  readonly type: TyId;
  readonly members: readonly DefId[];
}

export interface TypedAlias {
  readonly definition: DefId;
  readonly parameters: readonly TypeParameter[];
  readonly type: TyId;
}

export interface TypedEnum {
  readonly definition: DefId;
  readonly type: TyId;
  readonly members: readonly DefId[];
}

export interface TypedStorageDeclaration {
  readonly definition: DefId;
  readonly storage: TyId;
  readonly initializer: BodyId | null;
  readonly attributes: readonly HirAttribute[];
}

export interface TypedClassField extends TypedStorageDeclaration {
  readonly placement: ClassFieldPlacement;
}

export interface TypedStaticBlock {
  readonly template: TypedBodyTemplate;
}

export interface TypedIndexDeclaration {
  readonly definition: DefId;
  readonly key: TyId;
  readonly read: TyId;
  readonly write: TyId | null;
}

export interface TypedType {
  readonly type: TyId;
  readonly declarations: readonly DefId[];
}

export interface TypedPredicate {
  readonly parameter: DefId;
  readonly narrowed: TyId | null;
  readonly asserts: boolean;
}

export interface TypedTypeParameter {
  readonly parameter: TypeParameter;
}

export interface TypedImport {
  readonly target: ImportTarget;
}

export interface TypedImportBinding {
  readonly binding: SourceNodeRef;
}

export interface TypedModuleReference {
  readonly target: ImportTarget;
}

export interface TypedExport {
  readonly target: ImportTarget | null;
}

export interface TypedExportBinding {
  readonly binding: SourceNodeRef;
}

export interface TypedNamespaceExport extends TypedExportBinding {
  readonly definition: DefId;
}

export interface TypedExportAssignment {
  readonly definition: DefId;
  readonly type: TyId;
}

export interface TypedNamespace {
  readonly definition: DefId;
  readonly type: TyId;
  readonly template: TypedBodyTemplate | null;
}

export interface TypedSourceFile {
  readonly module: ModuleId;
  readonly template: TypedBodyTemplate | null;
}

export interface TypedPhase extends Phase {
  readonly CallArguments: TirCallArguments;
  readonly Token: null;
  readonly DefaultInitializer: TirDefaultInitializer;
  readonly Identifier: TypedName;
  readonly PrivateIdentifier: TypedName;
  readonly QualifiedName: TypedName;
  readonly ComputedPropertyName: TypedPropertyKey;
  readonly Decorator: TypedDecorator;
  readonly EmptyStatement: null;
  readonly IfStatement: null;
  readonly DoStatement: null;
  readonly WhileStatement: null;
  readonly ForStatement: null;
  readonly ForInOrOfStatement: TypedIteration;
  readonly BreakStatement: TypedControlTransfer;
  readonly ContinueStatement: TypedControlTransfer;
  readonly ReturnStatement: null;
  readonly WithStatement: null;
  readonly SwitchStatement: null;
  readonly CaseBlock: null;
  readonly CaseClause: TypedCase;
  readonly ThrowStatement: null;
  readonly TryStatement: null;
  readonly CatchClause: null;
  readonly DebuggerStatement: null;
  readonly LabeledStatement: TypedControlTransfer;
  readonly ExpressionStatement: null;
  readonly Block: null;
  readonly VariableStatement: null;
  readonly VariableDeclaration: TypedBinding | TypedPatternVariable;
  readonly VariableDeclarationList: TypedVariableList;
  readonly BindingPattern: TypedBindingPattern;
  readonly ParameterDeclaration: TypedParameter;
  readonly BindingElement: TypedBindingElement;
  readonly MissingDeclaration: null;
  readonly FunctionDeclaration: TypedCallable;
  readonly ClassDeclaration: TypedClass;
  readonly ClassExpression: TypedClassValue;
  readonly HeritageClause: TypedHeritage;
  readonly InterfaceDeclaration: TypedInterface;
  readonly TypeAliasDeclaration: TypedAlias;
  readonly EnumMember: TypedStorageDeclaration;
  readonly EnumDeclaration: TypedEnum;
  readonly ModuleBlock: null;
  readonly NotEmittedStatement: null;
  readonly NotEmittedTypeElement: null;
  readonly ImportDeclaration: TypedImport;
  readonly ExternalModuleReference: TypedModuleReference;
  readonly NamespaceImport: TypedImportBinding;
  readonly NamedImports: null;
  readonly ExportAssignment: TypedExportAssignment;
  readonly NamespaceExportDeclaration: TypedExportBinding;
  readonly NamespaceExport: TypedNamespaceExport;
  readonly NamedExports: null;
  readonly ExportSpecifier: TypedExportBinding;
  readonly CallSignatureDeclaration: TypedCallable;
  readonly ConstructSignatureDeclaration: TypedCallable;
  readonly ConstructorDeclaration: TypedCallable;
  readonly GetAccessorDeclaration: TypedCallable;
  readonly SetAccessorDeclaration: TypedCallable;
  readonly IndexSignatureDeclaration: TypedIndexDeclaration;
  readonly MethodSignatureDeclaration: TypedCallable;
  readonly MethodDeclaration: TypedCallable;
  readonly PropertySignatureDeclaration: TypedStorageDeclaration;
  readonly PropertyDeclaration: TypedClassField;
  readonly SemicolonClassElement: null;
  readonly ClassStaticBlockDeclaration: TypedStaticBlock;
  readonly OmittedExpression: TypedOmission;
  readonly ExcludedExpression: never;
  readonly KeywordExpression: TypedKeyword;
  readonly StringLiteral: TypedString;
  readonly NumericLiteral: TypedNumber;
  readonly BigIntLiteral: TypedBigInt;
  readonly RegularExpressionLiteral: TypedValue;
  readonly NoSubstitutionTemplateLiteral: TypedString;
  readonly BinaryExpression: TypedBinary;
  readonly PrefixUnaryExpression: TypedPrefix;
  readonly PostfixUnaryExpression: TypedUpdate;
  readonly YieldExpression: TypedProtocolValue;
  readonly ArrowFunction: TypedClosure;
  readonly FunctionExpression: TypedClosure;
  readonly AsExpression: TypedValue;
  readonly SatisfiesExpression: TypedValue;
  readonly ConditionalExpression: TypedConditional;
  readonly PropertyAccessExpression: TypedMember;
  readonly ElementAccessExpression: TypedElement;
  readonly CallExpression: TypedCall;
  readonly NewExpression: TypedClassConstruction;
  readonly MetaProperty: TypedValue;
  readonly NonNullExpression: TypedValueOccurrence;
  readonly SpreadElement: TypedSpread;
  readonly TemplateExpression: TypedTemplate;
  readonly TemplateSpan: null;
  readonly TaggedTemplateExpression: TypedApplication;
  readonly ParenthesizedExpression: TypedValueOccurrence;
  readonly ArrayLiteralExpression: TypedConstruction;
  readonly ObjectLiteralExpression: TypedConstruction;
  readonly SpreadAssignment: TypedObjectSpread;
  readonly PropertyAssignment: TypedProperty;
  readonly ShorthandPropertyAssignment: TypedShorthand;
  readonly DeleteExpression: TypedUnary;
  readonly TypeOfExpression: TypedUnary;
  readonly VoidExpression: TypedUnary;
  readonly AwaitExpression: TypedProtocolValue;
  readonly TypeAssertion: TypedValue;
  readonly KeywordTypeNode: TypedType;
  readonly UnionTypeNode: TypedType;
  readonly IntersectionTypeNode: TypedType;
  readonly ConditionalTypeNode: TypedType;
  readonly TypeOperatorNode: TypedType;
  readonly InferTypeNode: TypedType;
  readonly ArrayTypeNode: TypedType;
  readonly IndexedAccessTypeNode: TypedType;
  readonly TypeReferenceNode: TypedType;
  readonly ExpressionWithTypeArguments: TypedInstantiation;
  readonly LiteralTypeNode: TypedType;
  readonly ThisTypeNode: TypedType;
  readonly TypePredicateNode: TypedPredicate;
  readonly ImportAttribute: null;
  readonly ImportAttributes: null;
  readonly TypeQueryNode: TypedType;
  readonly MappedTypeNode: TypedType;
  readonly TypeLiteralNode: TypedType;
  readonly TupleTypeNode: TypedType;
  readonly NamedTupleMember: TypedType;
  readonly OptionalTypeNode: TypedType;
  readonly RestTypeNode: TypedType;
  readonly ParenthesizedTypeNode: TypedType;
  readonly FunctionTypeNode: TypedType;
  readonly ConstructorTypeNode: TypedType;
  readonly TemplateHead: null;
  readonly TemplateMiddle: null;
  readonly TemplateTail: null;
  readonly TemplateLiteralTypeNode: TypedType;
  readonly TemplateLiteralTypeSpan: TypedType;
  readonly PartiallyEmittedExpression: null;
  readonly JsxElement: null;
  readonly JsxAttributes: null;
  readonly JsxNamespacedName: null;
  readonly JsxOpeningElement: null;
  readonly JsxSelfClosingElement: null;
  readonly JsxFragment: null;
  readonly JsxOpeningFragment: null;
  readonly JsxClosingFragment: null;
  readonly JsxAttribute: null;
  readonly JsxSpreadAttribute: null;
  readonly JsxClosingElement: null;
  readonly JsxExpression: null;
  readonly JsxText: null;
  readonly SyntaxList: null;
  readonly JSDoc: null;
  readonly JSDocTypeExpression: null;
  readonly JSDocNonNullableType: null;
  readonly JSDocNullableType: null;
  readonly JSDocAllType: null;
  readonly JSDocVariadicType: null;
  readonly JSDocOptionalType: null;
  readonly JSDocTypeTag: null;
  readonly JSDocUnknownTag: null;
  readonly JSDocTemplateTag: null;
  readonly JSDocReturnTag: null;
  readonly JSDocPublicTag: null;
  readonly JSDocPrivateTag: null;
  readonly JSDocProtectedTag: null;
  readonly JSDocReadonlyTag: null;
  readonly JSDocOverrideTag: null;
  readonly JSDocDeprecatedTag: null;
  readonly JSDocSeeTag: null;
  readonly JSDocImplementsTag: null;
  readonly JSDocAugmentsTag: null;
  readonly JSDocSatisfiesTag: null;
  readonly JSDocThrowsTag: null;
  readonly JSDocThisTag: null;
  readonly JSDocImportTag: null;
  readonly JSDocCallbackTag: null;
  readonly JSDocOverloadTag: null;
  readonly JSDocTypedefTag: null;
  readonly JSDocSignature: null;
  readonly JSDocNameReference: null;
  readonly SourceFile: TypedSourceFile;
  readonly ModuleDeclaration: TypedNamespace;
  readonly ImportEqualsDeclaration: TypedImportBinding;
  readonly ExportDeclaration: TypedExport;
  readonly ImportTypeNode: TypedType;
  readonly ImportClause: TypedImportBinding | null;
  readonly ImportSpecifier: TypedImportBinding;
  readonly JSDocText: null;
  readonly JSDocLink: null;
  readonly JSDocLinkPlain: null;
  readonly JSDocLinkCode: null;
  readonly TypeParameterDeclaration: TypedTypeParameter;
  readonly SyntheticReferenceExpression: null;
  readonly JSDocTypeLiteral: null;
  readonly JSDocParameterOrPropertyTag: null;
}

export type TirNode = SyntaxNode<TypedPhase>;

export type TirChapterTree =
  | { readonly kind: "checked-root"; readonly root: SourceFile<CheckedPhase> }
  | { readonly kind: "ready-root"; readonly root: TirModuleRoot };

export interface TirModuleRoot extends SourceFileHeader<TypedPhase> {
  readonly statements: NodeList<TirModuleStatement>;
}

export type TirModuleStatement =
  | { readonly kind: "ready-statement"; readonly node: NonFunctionStatement<TypedPhase> | (FunctionDeclaration<TypedPhase> & { readonly body: null }) }
  | { readonly kind: "checked-declaration"; readonly node: CheckedUnopenedDeclaration }
  | { readonly kind: "ready-callable"; readonly node: TirReadyCallable };

export interface TirReadyCallable extends FunctionDeclarationHeader<TypedPhase> {
  readonly parameters: NodeList<TirFormal>;
  readonly body: Block<TypedPhase>;
}

export type TirDefaultInitializer =
  | { readonly kind: "none" }
  | { readonly kind: "checked-default"; readonly root: Expression<CheckedPhase> }
  | { readonly kind: "ready-default"; readonly root: Expression<TypedPhase> };

export type TirFormal = ParameterDeclaration<TypedPhase>;

export type TirBodyRoot = TirModuleRoot | Block<TypedPhase> | Expression<TypedPhase>;

export type TirSyntaxOccurrence = TirNode | TirModuleRoot | TirReadyCallable;

export type TirTypedSyntax =
  | { readonly kind: "ordinary"; readonly node: TirNode }
  | { readonly kind: "module-root"; readonly node: TirModuleRoot }
  | { readonly kind: "ready-callable"; readonly node: TirReadyCallable }
  | { readonly kind: "formal"; readonly node: TirFormal };

export type TirChapterSyntax = TirTypedSyntax | { readonly kind: "checked"; readonly node: HirNode };

export type TirDefaultInitializerRead =
  | { readonly kind: "none" }
  | { readonly kind: "checked-default"; readonly root: () => Expression<CheckedPhase> }
  | { readonly kind: "ready-default"; readonly root: () => Expression<TypedPhase> };

export interface TirDefaultInitializerSlot {
  readonly kind: "default-initializer";
  readonly fields: readonly (string | number)[];
  readonly read: () => TirDefaultInitializerRead;
}

export type TirLayoutArgumentSlot =
  | { readonly kind: "layout-descriptor"; readonly fields: readonly (string | number)[];
      readonly read: () => ObjectLiteralExpression<CheckedPhase> }
  | { readonly kind: "field-selector"; readonly fields: readonly (string | number)[];
      readonly read: () => ArrowFunction<CheckedPhase> }
  | { readonly kind: "field-layout"; readonly fields: readonly (string | number)[];
      readonly read: () => Expression<TypedPhase> }
  | { readonly kind: "layout-operand"; readonly fields: readonly (string | number)[]; readonly read: () => TirLayoutOperand };

export type TirChapterSyntaxSlot =
  | { readonly kind: "syntax"; readonly fields: readonly (string | number)[]; readonly read: () => TirChapterSyntax | null }
  | { readonly kind: "statement"; readonly fields: readonly (string | number)[]; readonly read: () => TirModuleStatement }
  | TirDefaultInitializerSlot | TirLayoutArgumentSlot;

export type LayoutArgumentSlots = (arguments_: TirLayoutArguments | TirFieldOffsetArguments) => Iterable<TirLayoutArgumentSlot>;
export type ChapterSyntaxSlots = (subject: TirTypedSyntax) => Iterable<TirChapterSyntaxSlot>;
export type IsLayoutOperandBody = (body: BodyId) => boolean;
export type ReadChapterSyntaxSlot = (slot: TirChapterSyntaxSlot) => TirChapterSyntax | null;
export type ChapterStatementSyntax = (statement: TirModuleStatement) => TirChapterSyntax;
export type DefaultInitializerSyntax = (initializer: TirDefaultInitializer) => TirChapterSyntax | null;
export type DefaultInitializerSlot = (owner: DefaultInitializerOwner<TypedPhase>) => TirDefaultInitializerSlot;
export type AdmitDefaultInitializer = <Stop>(
  slot: TirDefaultInitializerSlot, field: () => Stop | null, edge: () => Stop | null,
  checked: (() => { readonly kind: "complete"; readonly value: Expression<CheckedPhase> } | { readonly kind: "refused"; readonly stop: Stop }) | null,
) => { readonly kind: "complete"; readonly value: TirDefaultInitializer } | { readonly kind: "refused"; readonly stop: Stop };
export type TirBodySyntaxOf = (root: TirBodyRoot) => TirTypedSyntax;
export type IndexChapterSyntax = (roots: Iterable<TirChapterSyntax>, slots: ChapterSyntaxSlots,
  admitEdge: () => boolean) => Iterable<TirChapterSyntax>;
export type BodyOccurrenceSlots = (subject: TirTypedSyntax, containsNested: (body: BodyId) => boolean) => Iterable<TirChapterSyntaxSlot>;

export interface TirLocal {
  readonly id: LocalId;
  readonly declaration: SourceNodeRef;
  readonly name: string;
  readonly role: "parameter" | "binding" | "capture" | "catch" | "iteration";
  readonly capturedFrom: LocalRef | null;
  readonly mutable: boolean;
  readonly storage: TyId;
}

export interface TirClassReceiver {
  readonly declaration: ItemNodeRef;
  readonly storage: TyId;
}

export interface TirBody {
  readonly body: BodyId;
  readonly owner: DefId;
  readonly bindings: ArtifactBindings;
  readonly lexicalBindings: BindingVector;
  readonly dependence: "parametric" | "binding-dependent";
  readonly signature: SigId;
  readonly completion: TyId;
  readonly yielded: TyId | null;
  readonly sent: TyId | null;
  readonly classReceiver?: TirClassReceiver;
  readonly params: readonly TirFormal[];
  readonly locals: readonly TirLocal[];
  readonly root: TirBodyRoot;
  readonly nestedBodies: readonly BodyId[];
  readonly captures: readonly BodyCaptureRow[];
  readonly scopes: readonly HirLexicalScope[];
  readonly evidence: readonly TypeEvidence[];
  readonly asynchronous: boolean;
  readonly generator: boolean;
  readonly reachesEnd: boolean | null;
}

export interface TirModule {
  readonly module: ModuleId;
  readonly tree: TirChapterTree;
  readonly bodies: readonly TirBody[];
}

export type TirMemberOccurrence =
  | { readonly kind: "selection"; readonly node: NodeId; readonly ordinal: number }
  | { readonly kind: "construction-part"; readonly node: NodeId; readonly ordinal: number;
      readonly source: NodeRef; readonly destination: TypeComponent; readonly part: number };

export type TirBindingTarget =
  | { readonly kind: "body"; readonly instance: BodyInstance }
  | { readonly kind: "module"; readonly module: ModuleId };

export type StaticStorageOf = (declaration: ItemNodeRef) => TyId | null;

export type TirBindingOwnerVisit<Stop extends object> = (consume: (owner: DefId | null) => Stop | null) => Stop | null;
export type TirBindingScopesOf = <Stop extends object>(
  target: TirBindingTarget, subject: TirBody | TirModule, visitOwners: TirBindingOwnerVisit<Stop> | null,
) => { readonly kind: "complete"; readonly scopes: readonly BindingScope[] | null }
  | { readonly kind: "resource-stop"; readonly stop: Stop };

export type TirMemberEvidence = {
  readonly inventory: MemberInventory | null;
} & ({ readonly accessors?: never; readonly inheritedField?: never }
  | { readonly accessors: AppliedAccessorSelection; readonly inheritedField?: never }
  | { readonly accessors?: never; readonly inheritedField: BindingVector });

export interface TirSemanticVerifierInput extends HirBindingViews {
  readonly types: TypeTable;
  readonly bindingProjection?: { readonly interner: TypeInterner; readonly limits: TypeExpansionLimits };
  readonly selectedNativeFacts: InferenceNativeFacts;
  readonly declarationOf: (definition: DefId) => InferenceDeclaration | null;
  readonly declarationSourceOf: (definition: DefId) => SourceNodeRef | null;
  readonly memberTableOf: (instance: BodyInstance, occurrence: TirMemberOccurrence) => TirMemberEvidence | null;
  readonly requiredEntriesOf: (instance: BodyInstance) => readonly number[] | null;
  readonly bodyOf: (instance: BodyInstance) => TirBody | null;
  readonly checkedBodyOf: <Stop extends object>(body: BodyId, admit: TirReadyReadAdmission<Stop>) =>
    { readonly kind: "complete"; readonly value: HirBody | null } | { readonly kind: "resource-stop"; readonly stop: Stop };
  readonly layoutOperandOf: (instance: BodyInstance) => Expression<TypedPhase> | null;
  readonly layoutAliasOf: ((body: BodyId) => CheckedLayoutAlias | null) | null;
  readonly immutableInitializerOf?: TirInitializerSourceOf;
  readonly nominalOf: (definition: DefId) => NominalDefinition | null;
  readonly nodeOf: (node: SourceNodeRef) => HirNode | null;
  readonly staticStorageOf: StaticStorageOf;
  readonly localExists: (local: LocalRef) => boolean;
  readonly diagnostics: readonly Diagnostic[];
}

export interface TirInitializerSource {
  readonly module: ModuleId;
  readonly declaration: VariableDeclaration<CheckedPhase>;
  readonly node: NodeId;
  readonly body: BodyId;
  readonly root: HirNode;
}

export type TirInitializerSourceOf = <Stop extends object>(
  item: ItemNodeRef, admit: (work: number, records: number) => Stop | null,
) => { readonly kind: "complete"; readonly value: TirInitializerSource | null } | { readonly kind: "resource-stop"; readonly stop: Stop };

export interface TirVerifierInput extends TirSemanticVerifierInput {
  readonly source: HirModule;
  readonly module: TirModule;
  readonly bindingScopesOf: TirBindingScopesOf;
}

export interface TirPrivateExecution {
  readonly instance: BodyInstance;
  readonly checked: HirBody;
  readonly placed: PlacedSignature;
  readonly body: TirBody;
}

export interface TirPrivateVerifierInput extends TirSemanticVerifierInput {
  readonly source: TirPrivateCheckedSource;
  readonly execution: TirPrivateExecution;
  readonly selection: TirPrivateGeometrySelection | TirPrivateInitializerSelection;
  readonly bindingScopesOf: <Stop extends object>(
    instance: BodyInstance, subject: TirBody, visitOwners: TirBindingOwnerVisit<Stop>,
  ) => { readonly kind: "complete"; readonly scopes: readonly BindingScope[] | null }
    | { readonly kind: "resource-stop"; readonly stop: Stop };
}

export interface TirPrivateCheckedSource {
  readonly module: ModuleId;
  readonly nodeAt: (node: NodeId) => HirNode | undefined;
  readonly bodyOf: (body: BodyId) => HirBody | undefined;
}

export interface TirPrivateGeometrySelection {
  readonly kind: "geometry";
  readonly call: NodeRef;
  readonly property: NodeId;
  readonly descriptor: NodeId;
}

export interface TirPrivateInitializerSelection {
  readonly kind: "initializer";
  readonly declaration: ItemNodeRef;
}

export type TirRule = "binding-element-role-exact" | "binding-capture-owner" | "body-owner" | "module-node-identity" | "node-reference" | "kind-children-shape" | "origin-range"
  | "parent-reference" | "local-dense" | "local-storage" | "binding-storage" | "type-closed"
  | "capture-qualified" | "capture-rows-agree" | "cross-owner-qualified" | "parameter-order" | "interface-instance-exact"
  | "occurrence-role" | "binary-role-operator" | "name-role-position" | "typed-value-occurrence" | "intrinsic-value-use" | "static-reference-exact" | "enum-reference-exact" | "initializer-reference-exact"
  | "argument-total" | "argument-parameter-order" | "argument-passing" | "omission-valid"
  | "authored-order-preserved" | "empty-spread-preserved" | "call-endpoints" | "completion-endpoint"
  | "binding-vector-complete" | "member-origin" | "accessor-activation" | "access-location" | "closure-capture-total" | "closure-capture-binding" | "operation-type" | "layout-call-exact"
  | "conversion-source" | "conversion-destination" | "conversion-deferred" | "conversion-operation" | "conversion-carried" | "refinement-destination"
  | "controlled-demand" | "protocol-total" | "protocol-thrown-unknown"
  | "permission-scope" | "deferred-parameters" | "error-diagnostic" | "evidence-reference" | "evidence-order"
  | "authored-node-ids-preserved" | "no-inserted-nodes" | "node-in-body-range"
  | "nested-template-identity" | "nested-instance-key" | "nested-boundary"
  | "template-shared-once" | "stable-order";

export interface TirNodeSite {
  readonly kind: "node";
  readonly module: ModuleId;
  readonly node: NodeId;
}

export type TirSite =
  | { readonly kind: "body"; readonly body: BodyId }
  | TirNodeSite;

// The structural key of a member selection: every field of its decision and of its selected getter and setter callees.
// Equal key data are equal selections. Total over a record whose lists have holes: a hole is projected as null.
export type MemberSelectionKey = (member: MemberSelection) => KeyData;
export type PrintTir = (body: TirBody) => string;
export type ParseTir = (text: string) => TextParseResult<TirBody>;
export type TirReadyRead =
  | { readonly kind: "prior" | "row" }
  | { readonly kind: "retain-publication-entry" }
  | { readonly kind: "deferred-type-support"; readonly work: number; readonly records: number }
  | { readonly kind: "native-signature-proof"; readonly work: number; readonly records: number }
  | { readonly kind: "source-field-proof"; readonly work: number; readonly records: number }
  | { readonly kind: "binding-projection-limit"; readonly body: BodyId; readonly origin: Origin;
      readonly limit: Extract<TypeTransform<never>, { readonly kind: "resource-limit" }> }
  | { readonly kind: "artifact"; readonly instance: BodyInstance }
  | { readonly kind: "bindings"; readonly bindings: BindingVector }
  | { readonly kind: "static-item"; readonly declaration: ItemNodeRef }
  | { readonly kind: "source-declaration"; readonly definition: DefId }
  | { readonly kind: "member"; readonly instance: BodyInstance; readonly occurrence: TirMemberOccurrence }
  | { readonly kind: "module-scope"; readonly module: ModuleId };
export type TirReadyReadAdmission<Stop extends object> = (request: TirReadyRead) => Stop | null;
export interface ForwardingEvidenceInput {
  readonly checked: HirBody;
  readonly selected: TirBody;
  readonly placement: Signature;
  readonly provided: number;
}
export interface ForwardedFormalResult {
  readonly formal: DefId;
  readonly local: LocalRef;
  readonly read: NodeRef;
  readonly returned: NodeRef;
  readonly physical: TyId;
}
export type SynchronousForwardingOf = <Stop extends object>(input: ForwardingEvidenceInput,
  admit: TirReadyReadAdmission<Stop>) =>
  | { readonly kind: "complete"; readonly value: ForwardedFormalResult | null }
  | { readonly kind: "resource-stop"; readonly stop: Stop };
export interface ForwardedOverloadInput {
  readonly selection: ApplicationSelection;
  readonly advertised: Signature;
  readonly implementation: ForwardingEvidenceInput;
  readonly types: TypeTable;
  readonly native: InferenceNativeFacts;
}
export interface ForwardedOverloadResult {
  readonly evidence: ForwardedFormalResult;
  readonly result: TyId;
}
export type ForwardedOverloadOf = <Stop extends object>(input: ForwardedOverloadInput, admit: TirReadyReadAdmission<Stop>) =>
  | { readonly kind: "complete"; readonly value: ForwardedOverloadResult | null }
  | { readonly kind: "incompatible"; readonly returned: NodeRef }
  | { readonly kind: "resource-stop"; readonly stop: Stop };
export type TirVerificationResult<Site, Stop extends object> =
  | { readonly kind: "complete"; readonly violations: readonly Violation<TirRule, Site>[] }
  | { readonly kind: "resource-stop"; readonly stop: Stop };
export type VerifyTirBody<Stop extends object> = (body: TirBody) => TirVerificationResult<TirSite, Stop>;
export type VerifyTir = <Stop extends object>(input: TirVerifierInput | TirPrivateVerifierInput, admit: TirReadyReadAdmission<Stop>) =>
  VerifyTirBody<Stop>;
export type TirOperationsOf = (input: TirVerifierInput, instance: BodyInstance) =>
  readonly { readonly operation: TypedOperation; readonly node: NodeRef; readonly origin: Origin }[];
export type VerifyTirModule = <Stop extends object>(
  input: TirVerifierInput,
  module: TirModule,
  admit: TirReadyReadAdmission<Stop>,
) => TirVerificationResult<TirNodeSite, Stop>;
