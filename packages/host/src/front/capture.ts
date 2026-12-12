import type { ArgumentPassingFact, Diagnostic as CheckerDiagnostic, FieldFact, Node, ResolvedAliasTarget, ResolvedCallSelectionEvidence, ResolvedSourceCallInfo, ResolvedSourceGeneratorInfo, ResolvedSourceTypeInfo, Signature, SourceFile, Symbol as CheckerSymbol, Type, TypeCheckerQueries, TypeIndexInfo, TypeReferenceArgumentInfo, TypeShapeQueries } from "@tsonic/tsts";
import type { CompletedRestTupleUnion, NativeCheckerAdmission, ResolvedCallInferenceContribution, ResolvedCheckedCallCandidateEvidence, ResolvedCheckedComponentEvidence, ResolvedCheckerBackingConstraint, ResolvedSourceElementAccessInfo, ResolvedSourceIterationInfo, ResolvedSourcePropertyAccessInfo, RetainedTypeAliasApplication, SourceMarkerFact, SourceTypeRequest, TypePropertyHeader, TypePropertyInfo, TypePropertyInventory } from "@tsonic/tsts";
import type { TypeSubstitutionComponents } from "@tsonic/tsts";
import { argumentPassingFactKey, defaultValueFactKey, fieldFactKey, hasDeclaredIndexReadEvidence, pointerFactKey, pointerOperationFactKey, providerTypeFamilyFactKey, providerVirtualDeclarationFactKey,
  rawPointerFactKey, sourceMarkerFactKey, sourcePrimitiveFactKey, structFactKey, TypeFlagsConditional, TypeFlagsEnumLike, TypeFlagsIndexedAccess, TypeFlagsSubstitution, TypeFlagsUniqueESSymbol } from "@tsonic/tsts";
import type { Cause, CheckerDiagnosticRef, Diagnostic, InvariantFailure, Result } from "../diag/contract.js";
import { hostDiagnosticCode, resourceLimitDiagnostic, throwInvariant } from "../diag/index.js";
import type { ModuleId, NodeId } from "../ids/contract.js";
import { nodeId, rawCandidateListId, rawComponentId, rawDataLayoutId, rawMemberTableId, rawSignatureId, rawSymbolId, rawTypeId } from "../ids/index.js";
import type * as Hir from "../ir-hir/contract.js";
import type { RawComponentId, RawSignatureId, RawSymbolId, RawTypeId } from "../ids/contract.js";
import type {
  CaptureDeps, CheckedProgram, RawArgumentBinding, RawAuthoredArgument, RawBinding, RawBindingTarget, RawCallSelection, RawCallableAssociation, RawCandidateList, RawCoreCapture, RawCheckedType, RawCheckerViews, RawComponent, RawComponentStep, RawDiagnosticCoverage, RawFact, RawIndexSignature, RawInferenceContribution, RawLiteral, RawMember, RawMemberOrigin, RawMemberKey, RawMemberTable, RawMemberUse, RawModule, RawModuleExport, RawModuleLink, RawNodeRef, RawParameter, RawPropertyName, RawProviderDeclaration, RawReference, RawSignature, RawStorageCapture, RawSymbol, RawTypeArgument, RawTypeForm,
} from "./contract.js";
import type { RawApplication, RawCallCandidate, RawCallReceiverBindings, RawComputedMemberKey, RawConditionalBranch, RawConstraint, RawDataLayout, RawEnum, RawEnumConstant, RawEnumMember, RawLexicalCallee,
  RawClassDescription, RawFieldMarker, RawInterfaceDescription, RawInterfaceGroup, RawInterfaceGroupEvidence, RawLayoutConstruction, RawLayoutOperand, RawLayoutQuery, RawLayoutSelector, RawObjectMemberSlot,
  RawAtomicIteration, RawIterationMechanism, RawIteratorCall, RawIteratorRead, RawIteratorResultArm, RawMarkers, RawMemberHeader, RawPointerOperation, RawPointerType, RawSafety,
  RawAwaitRoute, RawGeneratorChannelBinding, RawNumericLiteral, RawProtocolCapture, RawSynchronousIteratorExecution } from "./contract.js";
import { ExtensionTable, OpenedProgram } from "./handles.js";
import { projectProviderModel } from "./provider-model.js";
import type { FileNumbering, FileSyntaxEntry } from "./handles.js";
import { captureNode, expressionKinds, typeNodeKinds } from "./syntax-capture.js";
import type { SyntaxCaptureContext } from "./syntax-support.js";
import type { RawStaticFamilyQualifier, RawSymbolTarget, RawWriteSite } from "./contract.js";
import { authoredNumericType, capturePragmas, originOf, writtenCompoundAssignmentKinds } from "./syntax-support.js";
import { classQualifierTerminalOf, isModuleBindingKind, readLayoutDescriptor, readLayoutSelector } from "../ir-hir/index.js";
import { captureFileDiagnostics } from "./diagnostics.js";
import { sameSource } from "./bindings.js";

const invariant = (message: string): InvariantFailure => ({ owner: "front", query: null, origin: null, message });
const available = <Value>(value: Value): RawFact<Value> => ({ kind: "available", value });
const notProvided = <Value>(): RawFact<Value> => ({ kind: "unavailable", reason: "not-provided", causes: [] });

/** The declaration kinds whose node is the declaration of a callable with a signature and possibly a body. */
const callableKinds: readonly string[] = ["KindFunctionDeclaration", "KindArrowFunction", "KindFunctionExpression", "KindCallSignature", "KindConstructSignature",
  "KindConstructor", "KindMethodDeclaration", "KindMethodSignature", "KindGetAccessor", "KindSetAccessor"];
interface InterfaceCaptureSession {
  descriptions: Set<Type> | null;
  declarations: Map<Type, readonly [Node, ...Node[]]> | null;
  applications: Map<Type, TypeInterfaceApplication> | null;
  groups: Map<Type, RawInterfaceGroupEvidence> | null;
}

/**
 * The tables of one capture, built while the module's nodes are read. Each table's identities are positions in it,
 * assigned in the order the module's nodes are visited, so that a capture of equal inputs gives equal tables.
 */
interface CaptureTables {
  globalEnvironment: Extract<RawTypeForm, { readonly kind: "source-environment" }> | null;
  readonly types: RawCheckedType[];
  readonly components: RawComponent[];
  readonly signatures: RawSignature[];
  readonly members: RawMemberTable[];
  readonly candidates: RawCandidateList[];
  readonly memoryDescriptors: RawLayoutConstruction[];
  readonly symbols: RawSymbol[];
  readonly completedSourceReferences: Map<Node, RawNodeRef>;
  lexicalTypeSources: Set<RawNodeRef> | null;
  authoredSourceTypes: Map<Node, ResolvedSourceTypeInfo> | null;
  callReads: Map<Node, CallRead> | null;
  iterations: Map<Node, CheckedSynchronousIteration> | null;
  literalArgumentContexts: Map<Node, LiteralAnnotation> | null;
  tupleContexts: Map<Node, TupleContextAssociation> | null;
  tupleLiteralReads: Map<Node, LiteralTupleUse> | null;
  tupleSpreadViews: Map<Node, Set<Type>> | null;
  readonly interfaceGroups: { readonly byTarget: Map<Type, RawInterfaceGroup>; readonly rows: RawInterfaceGroup[] };
  readonly interfaceCapture: InterfaceCaptureSession;
  readonly interfaceDescriptions: Map<Type, RawInterfaceDescription>;
  classDescriptions: Map<Type, RawClassDescription> | null;
  readonly symbolIds: Map<CheckerSymbol, RawSymbolId>;
  readonly signatureIds: Map<Signature, RawSignatureId>;
  readonly qualifiedSignatures: Map<Signature, Map<Node, Map<Type, Map<Node, Map<string, RawSignatureId>>>>>;
  readonly activeTypes: Map<Type, RawTypeId>;
  readonly activeQualifiedTypes: Map<BindingUse, Map<Type, RawTypeId>>;
  readonly activeIndexedAliases: Set<Node>;
  readonly activeMergedInventories: Map<CheckerSymbol, Type>;
  readonly activeMergedArguments: Set<RawTypeId>;
  mergedParameterOwners: Map<CheckerSymbol, ReadonlyMap<Node, Node>> | undefined;
  nextType: number;
  nextSignature: number;
  nextMember: number;
  readonly pending: CaptureTask[];
}

type OriginalTypeUse = RawNodeRef | Node;

interface ReceiverUse {
  readonly kind: "receiver";
  readonly type: Type;
  readonly target: CheckerSymbol;
  readonly nativeTarget: Type;
  readonly application: Node;
  readonly forwardedAlias: CheckerSymbol | null;
  readonly slots: ReadonlyMap<Type, ReceiverSlotUse>;
}

interface ReceiverSlotUse {
  readonly parameter: Type;
  readonly argument: Type;
  readonly source: Node;
  readonly declaration: Node | null;
  readonly composition?: ComposedUnionUse;
}

interface MemberBindingUse {
  readonly kind: "member";
  readonly receiver: ReceiverUse;
  readonly declarations: ReadonlySet<Node>;
}

interface ResultMemberBindingUse {
  readonly kind: "result-member";
  readonly receiver: SelectedMethodArrayResult;
  readonly declarations: ReadonlySet<Node>;
}

interface MethodCalleeUse {
  readonly kind: "method-callee";
  readonly result: SelectedMethodResult;
  readonly member: MemberBindingUse | ResultMemberBindingUse | null;
}

interface CallbackBindingUse {
  readonly kind: "callback";
  readonly receiver: ReceiverUse;
  readonly syntax: Node;
  readonly type: Type;
  readonly original: Signature;
  readonly selected: Signature;
}

interface CallbackInputUse {
  readonly kind: "callback-input";
  readonly receiver: ReceiverUse;
  readonly syntax: Node;
  readonly optional: boolean;
  readonly original: Type;
  readonly selected: Type;
}

type CallableUse = MemberBindingUse | CallbackBindingUse | ResultMemberBindingUse;
interface InterfaceDescriptionUse {
  readonly kind: "interface-description";
  readonly target: Type;
}
type BindingUse = ReceiverUse | CallableUse | MethodCalleeUse | SelectedMethodResult | UnionArmUse | AuthoredFormalArms | DeclaredArgumentsUse | TupleProjectionUse
  | AppliedRestTupleUnion | ContextualTupleUse | BindingPatternTuple | LiteralTupleUse | DirectResultUse | ComposedUnionUse | DeclaredRestUse | InterfaceDescriptionUse | ClassSlotUse;
type FormalUse = Node | CallbackInputUse | ReceiverProjectionUse | RestInput | ComposedUnionUse | SelectedMethodTuple;

interface ReceiverProjectionUse {
  readonly kind: "receiver-projection";
  readonly receiver: ReceiverUse;
  readonly syntax: Node;
  readonly source: { readonly kind: "result"; readonly signature: Signature }
    | { readonly kind: "tuple-array-result"; readonly signature: Signature; readonly element: Node }
    | { readonly kind: "formal"; readonly type: Type };
}

interface UndefinedUnionSyntax {
  readonly node: Node;
  readonly parameter: Node;
  readonly name: Node;
  readonly absent: Node;
}

interface UnionResultUse {
  readonly kind: "union-result";
  readonly syntax: UndefinedUnionSyntax;
  readonly original: Signature;
  readonly receiver: ReceiverUse;
}

interface UnionArmUse {
  readonly kind: "union-arm";
  readonly type: Type;
  readonly source: Node;
}

interface AuthoredFormalArms {
  readonly kind: "authored-formal-arms";
  readonly sources: ReadonlyMap<Type, Node | DeclaredArgumentsUse>;
}

interface AppliedRestTupleUnion {
  readonly kind: "applied-rest-tuple-union";
  readonly position: RawComponentId;
  readonly proof: CompletedRestTupleUnion;
}

interface RestArraySyntax {
  readonly array: Node;
  readonly owner: Node;
  readonly named: { readonly name: Node; readonly argument: Node; readonly binderName: Node };
  readonly reference: Node;
}

interface ComposedRestSyntax extends RestArraySyntax {
  readonly kind: "composed";
  readonly union: Node;
  readonly bare: Node;
  readonly bareName: Node;
}

interface DeclaredRestSyntax extends RestArraySyntax {
  readonly kind: "declared";
}

interface RestInput {
  readonly kind: "rest-input";
  readonly syntax: ComposedRestSyntax | DeclaredRestSyntax;
  readonly original: Type;
  readonly selected: Type;
  readonly receiver: ReceiverUse;
}

interface DeclaredRestUse {
  readonly kind: "declared-rest";
  readonly type: Type;
  readonly nativeTarget: Type;
  readonly slot: TypeReferenceArgumentInfo;
  readonly element: Node;
  readonly argument: DeclaredArgumentsUse;
}

interface ComposedUnionUse {
  readonly kind: "composed-union";
  readonly syntax: Node;
  readonly type: Type;
  readonly bare: Type;
  readonly source: Node;
  readonly declaration: Node;
  readonly reference: Type;
  readonly argument: DeclaredArgumentsUse;
}

interface DirectResultUse {
  readonly kind: "direct-result";
  readonly receiver: ReceiverUse;
  readonly original: Signature;
  readonly syntax: Node;
  readonly name: Node;
  readonly source?: Node;
}

interface DeclaredArgumentUse {
  readonly authored: Node;
  readonly selected: Node | TupleProjectionUse;
  readonly argument: Type;
  readonly primitive?: SelectedPrimitive;
}

interface DeclaredArgumentsUse {
  readonly kind: "declared-arguments";
  readonly slots: ReadonlyMap<Type, DeclaredArgumentUse>;
}

interface TupleProjectionUse {
  readonly kind: "tuple-projection";
  readonly syntax: Node;
  readonly original: Type;
  readonly receiver: ReceiverUse;
}

interface ContextualTupleUse {
  readonly kind: "contextual-tuple";
  readonly expression: Node;
  readonly syntax: Node;
  readonly original: Type;
  nextElement: number;
}

interface ContextualTupleSyntax {
  readonly kind: "contextual-tuple-syntax";
  readonly syntax: Node;
  readonly original: Type;
}

interface BindingPatternTuple {
  readonly kind: "binding-pattern-tuple";
  readonly pattern: Node;
  readonly original: Type;
}

type TupleContextAssociation = ContextualTupleUse | ContextualTupleSyntax;

interface LiteralTupleUse {
  readonly kind: "literal-tuple";
  readonly expression: Node;
  readonly original: Type;
}

interface AppliedTupleResult {
  readonly kind: "projected-operand";
  readonly role: "applied-tuple-result";
  readonly type: Type;
  readonly original: Type;
}

interface AppliedTupleSlot {
  readonly kind: "projected-operand";
  readonly role: "binding-tuple-slot";
  readonly type: Type;
}

type SignatureTupleRead = Node | AppliedTupleResult;
type TupleBindingRead = Node | LiteralTupleUse | AppliedTupleSlot;
type DeclaredRead = Node | DeclaredArgumentsUse | AuthoredFormalArms;
type TupleValueRead = TupleBindingRead | AppliedTupleResult | DeclaredRead;

interface SelectedMethodTuple {
  readonly kind: "projected-operand";
  readonly role: "selected-method-tuple";
  readonly type: Type;
}

type NativeInterfaceSelection = Extract<SelectedCall["interfaceApplication"], { readonly kind: "selected-interface" }>;

interface PreparedInterfaceCall {
  readonly fragment: Node;
  readonly declarationSignature: Signature;
  readonly application: TypeInterfaceApplication;
  readonly rows: NativeInterfaceSelection["typeArguments"];
  readonly self: Type | undefined;
}

interface SelectedMethodSelection {
  readonly kind: "selected-method-result";
  readonly selection: SelectedCall;
  readonly declarationSignature: Signature;
  readonly access: NonNullable<SelectedCall["calleeAccess"]>;
  readonly type: Type;
  memberAtCall: RawSignatureId | null;
}

interface SelectedMethodArrayResult extends SelectedMethodSelection {
  readonly carrier: "array";
  readonly array: TypeInterfaceApplication;
  readonly slot: TypeReferenceArgumentInfo;
  readonly tuple: SelectedMethodTuple;
}

interface SelectedMethodDirectTuple {
  readonly kind: "projected-operand";
  readonly role: "selected-method-direct-tuple";
  readonly type: Type;
  readonly invocation: RawNodeRef;
  readonly callee: RawNodeRef;
}

type SelectedMethodResult = SelectedMethodArrayResult |
  (SelectedMethodSelection & { readonly carrier: "direct-tuple"; readonly tuple: SelectedMethodDirectTuple });

type ProjectedOperandUse = AppliedTupleResult | AppliedTupleSlot | SelectedMethodTuple | SelectedMethodDirectTuple | ({
  readonly kind: "projected-operand";
  readonly type: Type;
} & (
  | { readonly role: "indexed-result" | "indexed-tuple-object" | "declared-tuple-argument" | "receiver-tuple-result" }
  | { readonly role: "iteration-element"; readonly occurrence: RawNodeRef }
  | { readonly role: "interface-call-binding"; readonly invocation: RawNodeRef; readonly parameter: RawNodeRef; readonly ordinal: number }
  | { readonly role: "tuple-element" | "spread-union-member" | "rest-union-member"; readonly parent: RawComponent; readonly ordinal: number }
  | { readonly role: "spread-tuple-element"; readonly invocation: RawNodeRef; readonly ordinal: number }
  | { readonly role: "spread-element-view"; readonly occurrence: RawNodeRef; readonly tuples: ReadonlySet<Type> }
));

type ResultBindingUse = ReceiverProjectionUse | UnionResultUse | DirectResultUse;
interface MergedSlotUse {
  readonly kind: "merged-slot";
  readonly type: Type;
  readonly declarations: readonly [RawNodeRef, ...RawNodeRef[]];
}

interface ClassSlotUse {
  readonly kind: "class-slot";
  readonly type: Type;
  readonly parameter: Node;
}

type TypeBindingUse = BindingUse | ResultBindingUse | CallbackInputUse | RestInput | ProjectedOperandUse | MergedSlotUse;

interface SignatureBindingUse {
  readonly formals: ReadonlyMap<number, FormalUse> | null;
  readonly result: ResultBindingUse | AppliedTupleResult | SelectedMethodResult | DeclaredArgumentsUse | null;
}

type CaptureTask =
  | { readonly kind: "type"; readonly id: RawTypeId; readonly answer: ResolvedSourceTypeInfo; readonly position: RawComponentId;
      readonly originalUse: OriginalTypeUse | null; readonly bindingUse: TypeBindingUse | null; readonly literalNode: Node | null;
      readonly contextual: boolean; readonly selectedPrimitive?: SelectedPrimitive }
  | { readonly kind: "leave-type"; readonly id: RawTypeId; readonly type: Type; readonly key: BindingUse | null }
  | { readonly kind: "indexed-alias-scope"; readonly declaration: Node; readonly enter: boolean }
  | { readonly kind: "merged-inventory-scope"; readonly symbol: CheckerSymbol; readonly type: Type; readonly enter: boolean }
  | { readonly kind: "signature"; readonly id: RawSignatureId; readonly signature: Signature; readonly owner: RawNodeRef; readonly signatureKind: "call" | "construct"; readonly use: SignatureBindingUse | null }
  | { readonly kind: "signature-parameter"; readonly draft: SignatureDraft; readonly index: number };

interface SignatureDraft {
  readonly id: RawSignatureId;
  readonly signature: Signature;
  readonly target: RawSignatureId | null;
  readonly owner: RawNodeRef;
  readonly retainedOwner: RawNodeRef | null;
  readonly kind: "call" | "construct";
  readonly declaration: RawNodeRef | null;
  readonly parameterInfos: ReturnType<TypeShapeQueries["getSignatureParameterInfos"]>;
  readonly parameters: RawParameter[];
  readonly use: SignatureBindingUse | null;
}

/** The facts and edges a capture has admitted, and the first limit it met. */
interface CaptureMeter {
  facts: number;
  edges: number;
  refusal: Diagnostic | null;
}

interface CaptureAdmission {
  readonly deps: CaptureDeps;
  readonly path: string;
  readonly meter: CaptureMeter;
  readonly module: ModuleId;
}

interface CaptureScope extends CaptureAdmission {
  guardTests: Map<CheckerSymbol, Set<Node>> | null;
  generatorResumeSources: Map<Node, RawNodeRef> | null;
  readonly program: CheckedProgram;
  readonly file: SourceFile;
  readonly numericLiterals: Map<Node, RawNumericLiteral>;
  readonly syntaxOf: ReturnType<typeof captureNode>["syntaxOf"];
  readonly checked: OpenedProgramView;
  readonly checker: Omit<TypeCheckerQueries, "getTypeAtLocation" | "getTypeFromTypeNode" | "getContextualType" |
    "getReturnTypeOfSignature" | "getResolvedCallInfo" | "getResolvedStorageInfo">;
  readonly shape: Omit<TypeShapeQueries, "getTypeFromTypeNode" | "getReturnTypeOfSignature" | "getSignatureParameterInfos">;
  readonly ownNodes: ReadonlyMap<Node, NodeId>;
  readonly sourceNodes: readonly Node[];
  readonly emptyCoreInventory: boolean;
  readonly emptyApplicationProviders: boolean;
  readonly emptyObservationInventory: boolean;
  readonly closedApplicationRoles: boolean;
  readonly closedCheckerExtensions: boolean;
  readonly registeredFixedArrayTypes: boolean;
  readonly registeredPointerTypes: boolean;
  readonly sourcePrimitiveFacts: boolean;
  readonly diagnosticRoots: Map<CheckerDiagnostic, CheckerDiagnosticRef>;
  readonly callCore: Map<NodeId, CallCore>;
  readonly storage: RawStorageCapture[];
  readonly tables: CaptureTables;
  rootAssignmentAnnotations: Map<Node, Node> | null;
  fieldSelectors: Map<NodeId, RawLayoutSelector> | null;
  invalidLayout: Diagnostic | null;
}

interface CallRead {
  readonly call: ResolvedSourceCallInfo;
  readonly read: SignatureTupleRead | SelectedMethodResult | null;
  readonly interfaceBinding: PreparedInterfaceCall | null;
  readonly construction: ConstructBindingUse | null;
}

interface ConstructBindingUse {
  readonly result: DeclaredArgumentsUse;
  readonly formals: ReadonlyMap<number, Node> | null;
}

interface LiteralAnnotation {
  readonly type: Type;
  readonly annotation: Node;
}

type MarkerApplication = NonNullable<Extract<RawMarkers["application"], { readonly kind: "available" }>["value"]>;
type TypedPointerOperation = Extract<RawPointerOperation, { readonly family: "typed-location"; readonly exportName: string }>;
type ArgumentPlacement = Extract<Extract<RawCoreCapture["argumentPassing"], { readonly kind: "available" }>["value"],
  { readonly role: "argument" }>;

type CallCore = MarkerApplication
  | { readonly role: "overload"; readonly symbol: CheckerSymbol; readonly declaration: NodeId }
  | { readonly role: "argument-placement"; readonly passing: ArgumentPlacement }
  | { readonly role: "pointer-operation"; readonly capture: TypedPointerOperation }
  | { readonly role: "target-default"; readonly application: MarkerApplication; readonly provider: RawProviderDeclaration | null }
  | { readonly role: "provider"; readonly receipt: RawProviderDeclaration; readonly safety: RawSafety | undefined }
  | { readonly role: "layout-construction"; readonly capture: RawLayoutConstruction; readonly provider: RawProviderDeclaration | undefined }
  | { readonly role: "layout-query"; readonly capture: RawLayoutQuery; readonly provider: RawProviderDeclaration | undefined }
  | "ordinary" | "base-initialization";

type LayoutRole =
  | { readonly kind: "construction"; readonly construction: "value" | "array" | "field" }
  | { readonly kind: "query"; readonly operation: RawLayoutQuery["operation"] };

function layoutRole(marker: SourceMarkerFact | undefined): LayoutRole | null {
  if (marker?.kind !== "call-marker") return null;
  switch (marker.marker) {
    case "memory-value-layout": return { kind: "construction", construction: "value" };
    case "memory-array-layout": return { kind: "construction", construction: "array" };
    case "memory-field-layout": return { kind: "construction", construction: "field" };
    case "memory-size": return { kind: "query", operation: "size" };
    case "memory-alignment": return { kind: "query", operation: "alignment" };
    case "memory-stride": return { kind: "query", operation: "stride" };
    case "memory-field-offset": return { kind: "query", operation: "field-offset" };
    default: return null;
  }
}

function typedPointerRole(marker: SourceMarkerFact | undefined): TypedPointerOperation["operation"] | null {
  if (marker?.kind !== "call-marker") return null;
  switch (marker.marker) {
    case "address-of": case "allocate": case "load": case "store": case "equal-pointer":
    case "hash-pointer": case "bind-pointer": case "project-pointer": return marker.marker;
    default: return null;
  }
}

type OpenedProgramView = ReturnType<typeof OpenedProgram.checked>;

const limitRefusal = (module: ModuleId, path: string, limit: string, maximum: number): Diagnostic =>
  resourceLimitDiagnostic({ owner: "front", limit, maximum, site: { kind: "file", path }, unit: { request: { query: "captureModule", key: module }, position: { kind: "result" } } });

function excludedExpressionOf(ast: OpenedProgramView["ast"], node: Node): Hir.ExcludedExpressionForm | null {
  switch (ast.kindName(node)) {
    case "KindJsxElement": return "JsxElement";
    case "KindJsxSelfClosingElement": return "JsxSelfClosingElement";
    case "KindJsxFragment": return "JsxFragment";
    case "KindCallExpression": return ast.kindName(ast.as.AsCallExpression(node)?.Expression) === "KindImportKeyword" ? "DynamicImport" : null;
    default: return null;
  }
}

/**
 * The one numbering of a file's nodes (V-1): their preorder, made by one iterative walk. A module's own capture and every
 * reference into another file use it; the syntax capture consumes it and checks, node by node, that it visits the nodes
 * in this order, so the two cannot disagree silently. It is made once per file and kept on the opened program (V-2),
 * whatever module asks, and never captures another file's syntax. The walk enforces the syntax-depth and node limits
 * before each node is numbered; a file over either is refused, with that refusal kept, and nothing of it is numbered.
 */
function fileNumberingOf(deps: CaptureDeps, program: CheckedProgram, path: string, module: ModuleId): FileSyntaxEntry["outcome"] {
  const cache = OpenedProgram.syntax(program);
  const limits = { maximumSyntaxDepth: deps.navigationCapture.maximumSyntaxDepth, maximumCapturedNodesPerModule: deps.navigationCapture.maximumCapturedNodesPerModule };
  const known = cache.get(path);
  if (known !== undefined) {
    if (known.limits.maximumSyntaxDepth !== limits.maximumSyntaxDepth || known.limits.maximumCapturedNodesPerModule !== limits.maximumCapturedNodesPerModule)
      throw new TypeError("front: one opened program is captured under one set of navigation capture limits");
    return known.outcome;
  }
  const keep = (outcome: FileSyntaxEntry["outcome"]): FileSyntaxEntry["outcome"] => { cache.set(path, { limits, outcome }); return outcome; };
  const checked = OpenedProgram.checked(program);
  const ast = checked.ast;
  const entry = OpenedProgram.file(program, module);
  if (entry === undefined || ast.getFileName(entry.file) !== path)
    return throwInvariant(invariant("A file of the opened program has no source file."));
  const file = entry.file;
  const nodes: Node[] = [];
  const ids = new Map<Node, NodeId>();
  const parents = new Map<Node, NodeId | null>();
  let excluded: Map<Node, Hir.ExcludedExpressionForm> | null = null;
  type Pending = { readonly node: Node; readonly depth: number; readonly parent: NodeId | null; next: Pending | null };
  let admitted = 0;
  let refusal: Diagnostic | null = null;
  const admitNode = (depth: number): boolean => {
    if (depth > limits.maximumSyntaxDepth) refusal = limitRefusal(module, path, "front.maximumSyntaxDepth", limits.maximumSyntaxDepth);
    else if (admitted >= limits.maximumCapturedNodesPerModule)
      refusal = limitRefusal(module, path, "front.maximumCapturedNodesPerModule", limits.maximumCapturedNodesPerModule);
    if (refusal !== null) return false;
    admitted += 1;
    return true;
  };
  if (!admitNode(1)) return keep({ kind: "refused", diagnostic: refusal ?? throwInvariant(invariant("A failed syntax admission has no original refusal.")) });
  let pending: Pending | null = { node: file, depth: 1, parent: null, next: null };
  while (pending !== null) {
    const next: Pending = pending;
    pending = next.next;
    const id = nodeId(nodes.length);
    ids.set(next.node, id);
    parents.set(next.node, next.parent);
    nodes.push(next.node);
    const form = excludedExpressionOf(ast, next.node);
    if (form !== null) {
      (excluded ??= new Map()).set(next.node, form);
      continue;
    }
    const depth = next.depth + 1;
    const children: { first: Pending | null; last: Pending | null } = { first: null, last: null };
    ast.forEachChildUntil(next.node, child => {
      if (child === undefined) return false;
      if (!admitNode(depth)) return true;
      const frame: Pending = { node: child, depth, parent: id, next: null };
      if (children.last === null) children.first = frame;
      else children.last.next = frame;
      children.last = frame;
      return false;
    });
    if (refusal !== null) return keep({ kind: "refused", diagnostic: refusal });
    if (children.last !== null) {
      children.last.next = pending;
      pending = children.first;
    }
  }
  const numbering: FileNumbering = { nodes, ids, parents, excluded };
  return keep({ kind: "numbered", numbering });
}

/** Admits facts or edges before they are added; the first one over its limit stops the capture with a refusal. */
function admit(scope: CaptureAdmission, dimension: "facts" | "edges", units = 1): boolean {
  if (scope.meter.refusal !== null) return false;
  const maximum = dimension === "facts" ? scope.deps.navigationCapture.maximumCapturedFactsPerModule : scope.deps.navigationCapture.maximumCapturedEdgesPerModule;
  if (units > maximum - scope.meter[dimension]) {
    scope.meter.refusal = limitRefusal(scope.module, scope.path, dimension === "facts" ? "front.maximumCapturedFactsPerModule" : "front.maximumCapturedEdgesPerModule", maximum);
    return false;
  }
  scope.meter[dimension] += units;
  return true;
}

function nativeCaptureAdmission(scope: CaptureAdmission): NativeCheckerAdmission<Diagnostic> {
  return (cost, units) => admit(scope, cost === "work" ? "edges" : "facts", units) ? null :
    scope.meter.refusal ?? throwInvariant(invariant("Native acquisition retains its actual first capture refusal."));
}

function nativeAliasApplication(scope: CaptureScope, type: Type, acquire: TypeShapeQueries["acquireTypeAliasApplication"]):
  RetainedTypeAliasApplication | undefined {
  if (scope.meter.refusal !== null) return undefined;
  const result = acquire(type, nativeCaptureAdmission(scope));
  if (result.kind === "refused" && result.stop !== scope.meter.refusal)
    return throwInvariant(invariant("Native alias acquisition must retain its actual first capture refusal."));
  return result.kind === "complete" ? result.value : undefined;
}

function sourceType(scope: CaptureScope, request: SourceTypeRequest): ResolvedSourceTypeInfo | undefined {
  if (scope.meter.refusal !== null) return undefined;
  const annotation = request.kind === "annotation" ? request.node : undefined;
  if (annotation !== undefined) {
    if (!admit(scope, "edges")) return undefined;
    const known = scope.tables.authoredSourceTypes?.get(annotation);
    if (known !== undefined) return known;
  }
  const result = scope.checker.acquireSourceType(request, nativeCaptureAdmission(scope));
  if (result.kind === "refused" && result.stop !== scope.meter.refusal)
    return throwInvariant(invariant("A source-type acquisition must retain its actual first capture refusal."));
  if (result.kind !== "complete") return undefined;
  if (annotation !== undefined) {
    const answer = authoredAliasAnswer(scope, annotation, result.value);
    if (answer === undefined) return undefined;
    if (!admit(scope, "facts", scope.tables.authoredSourceTypes === null ? 2 : 1)) return undefined;
    (scope.tables.authoredSourceTypes ??= new Map()).set(annotation, answer);
    return answer;
  }
  return result.value;
}

function authoredAliasAnswer(scope: CaptureScope, annotation: Node, answer: ResolvedSourceTypeInfo | undefined): ResolvedSourceTypeInfo | undefined {
  if (answer === undefined || answer.causes.length !== 0 || !scope.shape.isAny(answer.type)) return answer;
  const ast = scope.checked.ast;
  if (ast.kindName(annotation) !== "KindTypeReference") return answer;
  if (!admit(scope, "edges")) return undefined;
  let name = ast.as.AsTypeReferenceNode(annotation)?.TypeName;
  while (name !== undefined) {
    if (!admit(scope, "edges")) return undefined;
    let symbol = scope.checker.getSymbolAtLocation(name);
    let seen: Set<CheckerSymbol> | null = null;
    while (symbol !== undefined) {
      if (!admit(scope, "edges")) return undefined;
      const step = scope.checker.getAliasStep(symbol);
      const failure = step?.kind === "exported-value-member" ? step.member : step;
      if (failure?.kind === "unresolved")
        return admit(scope, "facts", 2) ? { ...answer, causes: [failure.cause] } : undefined;
      if (step?.kind !== "symbol" || seen?.has(step.symbol) === true) break;
      if (!admit(scope, "facts", seen === null ? 2 : 1)) return undefined;
      (seen ??= new Set()).add(symbol);
      symbol = step.symbol;
    }
    if (ast.kindName(name) !== "KindQualifiedName") break;
    if (!admit(scope, "edges")) return undefined;
    name = ast.as.AsQualifiedName(name)?.Left;
  }
  return answer;
}

function variableReadType(scope: CaptureScope, node: Node, answer: ResolvedSourceTypeInfo | undefined): ResolvedSourceTypeInfo | undefined {
  if (answer === undefined || answer.causes.length !== 0 || !scope.shape.isError(answer.type)) return answer;
  if (!admit(scope, "edges")) return undefined;
  const variable = scope.checked.ast.as.AsVariableDeclaration(node);
  if (variable === undefined || variable.Type !== undefined || variable.Initializer === undefined) return answer;
  const initializer = sourceType(scope, { kind: "expression", node: variable.Initializer });
  if (initializer?.type !== answer.type || initializer.causes.length === 0) return answer;
  return initializer;
}

function signatureParameters(scope: CaptureScope, signature: Signature): SignatureDraft["parameterInfos"] | null {
  if (scope.meter.refusal !== null) return null;
  const result = scope.shape.acquireSignatureParameters(signature, nativeCaptureAdmission(scope));
  if (result.kind === "complete") return result.value;
  if (result.kind === "refused" && result.stop === scope.meter.refusal) return null;
  return throwInvariant(invariant("A signature parameter acquisition needs its actual checked owner or original refusal."));
}

function moduleOfFile(program: CheckedProgram, file: SourceFile, ast: OpenedProgramView["ast"]): ModuleId | undefined {
  return OpenedProgram.moduleAt(program, ast.getFileName(file));
}

function moduleSpecifier(ast: OpenedProgramView["ast"], node: Node, parent: Node | undefined): boolean {
  if (parent === undefined) return false;
  switch (ast.kindName(parent)) {
    case "KindImportDeclaration": case "KindJSImportDeclaration": return ast.as.AsImportDeclaration(parent)?.ModuleSpecifier === node;
    case "KindExportDeclaration": return ast.as.AsExportDeclaration(parent)?.ModuleSpecifier === node;
    default: return false;
  }
}

function annotationName(ast: OpenedProgramView["ast"], node: Node, parent: Node | undefined): boolean {
  const kind = ast.kindName(node);
  if (kind !== "KindIdentifier" && kind !== "KindQualifiedName") return false;
  switch (ast.kindName(parent)) {
    case "KindTypeReference": return ast.as.AsTypeReferenceNode(parent)?.TypeName === node;
    case "KindTypeQuery": return ast.as.AsTypeQueryNode(parent)?.ExprName === node;
    case "KindImportType": return ast.as.AsImportTypeNode(parent)?.Qualifier === node;
    case "KindQualifiedName": {
      const qualified = ast.as.AsQualifiedName(parent);
      return qualified?.Left === node || qualified?.Right === node;
    }
    default: return false;
  }
}

function annotationMeaning(scope: CaptureScope, parent: Node | undefined): "type" | "value" | null {
  const { ast } = scope.checked;
  let owner = parent;
  while (ast.kindName(owner) === "KindQualifiedName") {
    if (!admit(scope, "edges")) return null;
    owner = owner === undefined ? undefined : ast.parent(owner);
  }
  switch (ast.kindName(owner)) {
    case "KindTypeQuery": return "value";
    case "KindImportType": return ast.as.AsImportTypeNode(owner)?.IsTypeOf ? "value" : "type";
    default: return "type";
  }
}

function authoredHeritage(ast: OpenedProgramView["ast"], node: Node | undefined): boolean {
  if (ast.kindName(node) !== "KindExpressionWithTypeArguments") return false;
  const clause = ast.parent(node);
  if (ast.kindName(clause) !== "KindHeritageClause") return false;
  const owner = ast.kindName(ast.parent(clause));
  return owner === "KindInterfaceDeclaration" || owner === "KindClassDeclaration" || owner === "KindClassExpression";
}

function referenceTo(scope: CaptureScope, program: CheckedProgram, declaration: Node): RawNodeRef | null {
  if (scope.meter.refusal !== null) return null;
  const known = scope.tables.completedSourceReferences.get(declaration);
  if (known !== undefined) return known;
  const ast = scope.checked.ast;
  const file = ast.getSourceFile(declaration);
  if (file === undefined) return null;
  const module = moduleOfFile(program, file, ast);
  if (module === undefined) return null;
  let node: NodeId | undefined;
  if (file === scope.file) node = scope.ownNodes.get(declaration);
  else {
    const other = fileNumberingOf(scope.deps, program, ast.getFileName(file), module);
    if (other.kind === "refused") {
      scope.meter.refusal = other.diagnostic;
      return null;
    }
    node = other.numbering.ids.get(declaration);
  }
  if (node === undefined) return null;
  const reference = { module, node };
  scope.tables.completedSourceReferences.set(declaration, reference);
  return reference;
}

/**
 * Every growth below is admitted before anything is read for it, and returns null once the capture has met a limit:
 * the first refusal stops all further checker reads and rows (K-3341); the callers stop at the null.
 */
function component(scope: CaptureScope, root: RawNodeRef, step: RawComponentStep | null, prefix: RawComponentId | null = null): RawComponentId | null {
  if (!admit(scope, "facts")) return null;
  const id = rawComponentId(scope.tables.components.length);
  scope.tables.components.push({ id, root, path: step === null ? null : { prefix, step } });
  return id;
}

function appendComponent(scope: CaptureScope, parent: RawComponent, step: RawComponentStep): RawComponentId | null {
  const prefix = parent.path === null ? null : parent.id;
  return prefix !== null && !admit(scope, "edges") ? null : component(scope, parent.root, step, prefix);
}

/**
 * The captured form of a checker type. Scalars and memberless callable inventories retain the SDK's actual forms; any other form is a defect of
 * this capture's development frontier (a compiler defect, never a user diagnostic), named with the checker's own
 * text of the type.
 */
function capturedPropertyKey(scope: CaptureScope, node: Node | undefined, mappedKey?: Type): RawComputedMemberKey | null {
  if (node === undefined) return null;
  const selected = scope.checker.getEffectivePropertyName(node);
  if (selected?.kind === "string") return mappedKey === undefined || scope.shape.getStringLiteralTypeValue(mappedKey) === selected.name
    ? { kind: "text", value: selected.name } : null;
  if (selected?.kind === "numeric") {
    if (mappedKey !== undefined && mappedKey !== selected.type) return null;
    if (!admit(scope, "edges")) return null;
    const value = scope.shape.getNumericLiteralTypeValue(selected.type);
    if (typeof value !== "number") return throwInvariant(invariant("A selected numeric property key requires its actual checker number evidence."));
    return capturedNumericKey(scope, value, scope.checked.ast.as.AsComputedPropertyName(node)?.Expression ?? node);
  }
  if (selected?.kind !== "unique-symbol") return null;
  if (mappedKey !== undefined && mappedKey !== selected.type) return null;
  return capturedSymbolKey(scope, selected.type, node);
}

function capturedNumericKey(scope: CaptureScope, value: number, source: Node): RawComputedMemberKey {
  const ast = scope.checked.ast;
  const file = ast.getSourceFile(source);
  const module = file === undefined ? undefined : moduleOfFile(scope.program, file, ast);
  const input = module === undefined ? undefined : OpenedProgram.file(scope.program, module);
  if (module === undefined || input === undefined || input.file !== file)
    return throwInvariant(invariant("A numeric property key requires its actual admitted source file."));
  return { kind: "numeric", value, origin: originOf({ ast, module, displacement: input.displacement }, source) };
}

function capturedSymbolKey(scope: CaptureScope, type: Type, use: Node | null): RawComputedMemberKey | null {
  const symbol = scope.checker.getTypeSymbol(type);
  const declarations = symbol === undefined ? [] : scope.checker.getSymbolDeclarations(symbol);
  if (!admit(scope, "edges")) return null;
  const declaration = declarations[0];
  if (declarations.length !== 1 || declaration === undefined)
    return throwInvariant(invariant("A selected unique-symbol property key requires its actual unique declaration."));
  const source = referenceTo(scope, scope.program, declaration);
  if (scope.meter.refusal !== null) return null;
  if (source === null) return throwInvariant(invariant("A selected unique-symbol key requires its admitted original source declaration."));
  const wellKnown = use === null ? undefined : scope.checker.getResolvedWellKnownSymbolInfo(use);
  let directGlobalSymbol = false;
  if (wellKnown?.directGlobalReference === true && wellKnown.wellKnownDeclaration === declaration) {
    if (!admit(scope, "edges")) return null;
    directGlobalSymbol = OpenedProgram.file(scope.program, source.module)?.bundledLibrary === true;
  }
  return { kind: "symbol", declaration: source, directGlobalSymbol };
}

function capturedInventoryKey(scope: CaptureScope, declaration: Node): RawMemberKey | null {
  const ast = scope.checked.ast;
  const name = ast.name(declaration);
  if (ast.kindName(name) !== "KindPrivateIdentifier") return capturedPropertyKey(scope, name);
  if (!admit(scope, "edges")) return null;
  const identifier = ast.as.AsPrivateIdentifier(name);
  const owner = ast.parent(declaration);
  const kind = ast.kindName(owner);
  if (identifier === undefined || ast.parent(name) !== declaration ||
    owner === undefined || kind !== "KindClassDeclaration" && kind !== "KindClassExpression")
    return throwInvariant(invariant("A private member key requires its actual declaring class and authored private identifier."));
  const reference = referenceTo(scope, scope.program, owner);
  if (scope.meter.refusal !== null) return null;
  if (reference === null) return throwInvariant(invariant("A private member key requires its admitted declaring class."));
  return { kind: "private", owner: reference, name: identifier.Text };
}

function sourcePropertyKind(kind: string): boolean {
  return kind === "KindPropertyAssignment" || kind === "KindShorthandPropertyAssignment";
}

function capturedMemberOrigin(kind: string, reference: RawNodeRef, access: "read" | "write"): RawMemberOrigin {
  return sourcePropertyKind(kind) ? { kind: "source-member", occurrence: reference, access }
    : { kind: "declaration", declaration: reference, access };
}

interface MappedOwner {
  readonly node: Node;
  readonly declaration: RawNodeRef;
}

function missingMappedOrigin(): never {
  throw new TypeError("front: mapped property origin transport requires its actual selected mapped component");
}

function generatedMappedKey(scope: CaptureScope, type: Type, name: string, mapping: Node): RawComputedMemberKey | null {
  if (!admit(scope, "edges")) return null;
  const text = scope.shape.getStringLiteralTypeValue(type);
  if (text !== undefined) return text === name ? { kind: "text", value: text } : missingMappedOrigin();
  const number = scope.shape.getNumericLiteralTypeValue(type);
  if (typeof number === "number") return capturedNumericKey(scope, number, mapping);
  if ((type.flags & TypeFlagsUniqueESSymbol) !== 0) return capturedSymbolKey(scope, type, null);
  return missingMappedOrigin();
}

function mappedOwner(scope: CaptureScope, type: Type, node: Node | undefined): MappedOwner | null {
  if (!admit(scope, "edges")) return null;
  const ast = scope.checked.ast;
  if (node === undefined || ast.kindName(node) !== "KindMappedType") return missingMappedOrigin();
  const mapped = ast.as.AsMappedTypeNode(node);
  const parameter = mapped?.TypeParameter;
  if (mapped === undefined || mapped.NameType !== undefined || parameter === undefined ||
    ast.kindName(parameter) !== "KindTypeParameter" || ast.parent(parameter) !== node) return missingMappedOrigin();
  const symbol = scope.checker.getTypeSymbol(type);
  const declarations = scope.checker.getSymbolDeclarations(symbol);
  if (declarations.length !== 1 || declarations[0] !== node) return missingMappedOrigin();
  const authored = sourceType(scope, { kind: "annotation", node });
  if (scope.meter.refusal !== null) return null;
  if (authored === undefined || authored.causes.length !== 0 ||
    (type !== authored.type && scope.shape.getTypeReferenceTarget(type) !== authored.type)) return missingMappedOrigin();
  if (!admit(scope, "edges")) return null;
  const binder = scope.checker.getSymbolAtLocation(ast.name(parameter));
  const binders = scope.checker.getSymbolDeclarations(binder);
  if (binder === undefined || binders.length !== 1 || binders[0] !== parameter ||
    scope.checker.getTypeSymbol(scope.checker.getDeclaredTypeOfSymbol(binder)) !== binder) return missingMappedOrigin();
  const declaration = referenceTo(scope, scope.program, node);
  if (scope.meter.refusal !== null) return null;
  if (declaration === null) return missingMappedOrigin();
  return { node, declaration };
}

function appliedAliasOperand(scope: CaptureScope, receiver: Type, written: Node, owner: Node, value: Node): Node | undefined {
  const ast = scope.checked.ast;
  const original = sourceType(scope, { kind: "annotation", node: written });
  if (original?.type !== receiver || original.causes.length !== 0) return undefined;
  let source = unparenthesizedType(scope, written);
  let outer: { readonly aliasDeclaration: Node; readonly source: Node }[] | undefined;
  while (source !== undefined && admit(scope, "edges")) {
    const application = writtenApplication(scope, source);
    if (application?.name == null) return undefined;
    let target = scope.checker.getSymbolAtLocation(application.name);
    while (target !== undefined) {
      if (!admit(scope, "edges")) return undefined;
      const step = scope.checker.getAliasStep(target);
      if (step === undefined) break;
      if (step.kind !== "symbol") return undefined;
      target = step.symbol;
    }
    if (target === undefined || !admit(scope, "edges")) return undefined;
    const declarations = scope.checker.getSymbolDeclarations(target);
    const aliasDeclaration = declarations[0];
    if (declarations.length !== 1 || aliasDeclaration === undefined || ast.kindName(aliasDeclaration) !== "KindTypeAliasDeclaration"
      || !admit(scope, "facts")) return undefined;
    const layout = { aliasDeclaration, source };
    if (aliasDeclaration === owner) {
      let operand = aliasSlotAnnotation(scope, layout, value);
      for (let index = (outer?.length ?? 0) - 1; index >= 0 && operand !== undefined; index--) {
        if (!admit(scope, "edges")) return undefined;
        operand = aliasSlotAnnotation(scope, outer?.[index], operand);
      }
      return operand;
    }
    if (!admit(scope, "facts", outer === undefined ? 2 : 1)) return undefined;
    (outer ??= []).push(layout);
    source = unparenthesizedType(scope, ast.typeNode(aliasDeclaration));
  }
  return undefined;
}

function mappedValueSource(scope: CaptureScope, property: TypePropertyInfo, receiver: Type, written: Node | undefined): PrimitiveFieldSource | null {
  if (!scope.sourcePrimitiveFacts || !admit(scope, "edges")) return null;
  const ast = scope.checked.ast;
  const mapping = property.mapped?.declaration;
  if (mapping === undefined) return null;
  if (property.mapped?.valueSource !== undefined)
    return primitiveFieldAnnotation(scope, property.mapped.valueSource, property.type, property.optional);
  let value = unparenthesizedType(scope, ast.as.AsMappedTypeNode(mapping)?.Type);
  if (value === undefined) return null;
  const name = parameterReferenceName(scope, value);
  if (name !== undefined) {
    if (!admit(scope, "edges")) return null;
    const symbol = scope.checker.getSymbolAtLocation(name);
    const declaration = scope.checker.getSymbolDeclarations(symbol)[0];
    if (declaration !== undefined && ast.kindName(declaration) === "KindTypeParameter") {
      const alias = ast.parent(mapping);
      if (alias === undefined || ast.parent(declaration) !== alias || written === undefined || !admit(scope, "edges")) return null;
      value = appliedAliasOperand(scope, receiver, written, alias, value);
    }
  }
  return value === undefined ? null : primitiveFieldAnnotation(scope, value, property.type, property.optional);
}

function capturedMappedMember(scope: CaptureScope, property: TypePropertyInfo,
  owner: MappedOwner, position: RawComponentId, field: PrimitiveFieldSource | null, readType: (type: Type, step: RawComponentStep,
    use?: BindingUse | null, typeSource?: Node) => RawTypeId | null): RawMember | null {
  if (!admit(scope, "edges")) return null;
  const mapped = property.mapped;
  if (mapped === undefined || mapped.declaration !== owner.node || mapped.keyType === undefined)
    return missingMappedOrigin();
  const primary = scope.checker.getSymbolValueDeclaration(mapped.syntheticOrigin);
  const declarations: RawNodeRef[] = [];
  const found = new Set<Node>();
  for (let index = 0; index < property.rootSymbols.length; index += 1) {
    if (!admit(scope, "edges")) return null;
    const symbol = property.rootSymbols[index];
    if (symbol === undefined) return missingMappedOrigin();
    const sources = scope.checker.getSymbolDeclarations(symbol);
    for (let sourceIndex = 0; sourceIndex < sources.length; sourceIndex += 1) {
      if (!admit(scope, "edges")) return null;
      const source = sources[sourceIndex];
      if (source === undefined) return missingMappedOrigin();
      if (found.has(source)) continue;
      if (!admit(scope, "facts")) return null;
      const reference = referenceTo(scope, scope.program, source);
      if (scope.meter.refusal !== null) return null;
      if (reference === null) return missingMappedOrigin();
      found.add(source);
      declarations.push(reference);
    }
  }
  if (primary !== undefined && !found.has(primary)) return missingMappedOrigin();
  const key = primary === undefined ? generatedMappedKey(scope, mapped.keyType, property.name, owner.node)
    : capturedPropertyKey(scope, scope.checked.ast.name(primary), mapped.keyType);
  if (scope.meter.refusal !== null) return null;
  if (key === null) return missingMappedOrigin();
  const origins: RawMemberOrigin[] = [];
  const accessType = (access: "read" | "write"): RawTypeId | null => {
    if (!admit(scope, "facts")) return null;
    const evidence = { declaration: owner.declaration, source: position, key, access };
    const source = captureFieldSource(field, property.type);
    const type = readType(property.type, { kind: "mapped-member", ...evidence }, source?.arm, source?.annotation ?? undefined);
    if (type !== null) origins.push({ kind: "mapped", ...evidence });
    return type;
  };
  const read = accessType("read");
  if (read === null) return null;
  const write = property.readonly ? null : accessType("write");
  if (!property.readonly && write === null) return null;
  return { key, name: property.name, origins, declarations, getters: [], setters: [], readKind: "mapped",
    optional: property.optional, readonly: property.readonly, read: available(read), write: available(write) };
}

function capturedDeclaredMember(scope: CaptureScope, property: TypePropertyHeader, primary: Node):
  { readonly header: RawMemberHeader; readonly origin: RawNodeRef; readonly declarations: ReadonlySet<Node>;
    readonly getter: Node | undefined; readonly setter: Node | undefined } | null {
  const key = capturedInventoryKey(scope, primary);
  if (scope.meter.refusal !== null) return null;
  if (key === null) throw new TypeError("front: a member requires its actual selected source property-key evidence");
  const origin = referenceTo(scope, scope.program, primary);
  if (scope.meter.refusal !== null) return null;
  if (origin === null) return throwInvariant(invariant("A property value declaration must retain its actual admitted source identity."));
  const member = capturedMemberSources(scope, property, key, origin);
  if (member === null) return null;
  if (!member.declarations.has(primary))
    throw new TypeError("front: a member requires its actual declared or synthetic origin association");
  return member;
}

function capturedMemberSources<Source extends RawNodeRef | null>(scope: CaptureScope, property: TypePropertyHeader,
  key: RawMemberKey, origin: Source) {
  const declarations: RawNodeRef[] = [];
  const getters: RawNodeRef[] = [];
  const setters: RawNodeRef[] = [];
  let getter: Node | undefined;
  let setter: Node | undefined;
  const origins: RawMemberOrigin[] = [];
  const seen = new Set<Node>();
  let method = false;
  for (let rootIndex = 0; rootIndex < property.rootSymbols.length; rootIndex += 1) {
    if (!admit(scope, "edges")) return null;
    const root = property.rootSymbols[rootIndex];
    if (root === undefined) return throwInvariant(invariant("A selected property retains each actual checker root symbol."));
    const sources = scope.checker.getSymbolDeclarations(root);
    for (let sourceIndex = 0; sourceIndex < sources.length; sourceIndex += 1) {
      if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
      const source = sources[sourceIndex];
      if (source === undefined) return throwInvariant(invariant("A property root declaration inventory must be dense."));
      if (seen.has(source)) continue;
      seen.add(source);
      const kind = scope.checked.ast.kindName(source);
      if (kind === "KindInterfaceDeclaration" || kind === "KindTypeAliasDeclaration") continue;
      const parameterProperty = kind === "KindParameter" ? isParameterProperty(scope, source) : false;
      if (scope.meter.refusal !== null) return null;
      if (kind !== "KindVariableDeclaration" && kind !== "KindFunctionDeclaration" && kind !== "KindModuleDeclaration"
        && kind !== "KindPropertyDeclaration" && !sourcePropertyKind(kind)
        && kind !== "KindPropertySignature" && kind !== "KindMethodDeclaration" && kind !== "KindMethodSignature"
        && kind !== "KindGetAccessor" && kind !== "KindSetAccessor" && !parameterProperty)
        throw new TypeError(`front: property origin transport for the actual ${kind} declaration is not implemented`);
      const reference = referenceTo(scope, scope.program, source);
      if (scope.meter.refusal !== null) return null;
      if (reference === null) return throwInvariant(invariant("A property origin requires its actual admitted source declaration."));
      declarations.push(reference);
      if (kind === "KindGetAccessor") { getters.push(reference); getter ??= source; }
      if (kind === "KindSetAccessor") { setters.push(reference); setter ??= source; }
      method ||= kind === "KindMethodDeclaration" || kind === "KindMethodSignature";
      if (kind !== "KindSetAccessor") {
        if (!admit(scope, "facts")) return null;
        origins.push(capturedMemberOrigin(kind, reference, "read"));
      }
      if (!property.readonly && kind !== "KindGetAccessor") {
        if (!admit(scope, "facts")) return null;
        origins.push(capturedMemberOrigin(kind, reference, "write"));
      }
    }
  }
  if (declarations.length === 0)
    throw new TypeError("front: a member requires its actual declared or synthetic origin association");
  const header: RawMemberHeader = { key, name: property.name, origins, declarations, getters, setters,
    optional: property.optional, readonly: property.readonly,
    readKind: getters.length !== 0 || setters.length !== 0 ? "accessor" : method ? "method" : "property" };
  return { getter, setter, declarations: seen, header, origin };
}

function isParameterProperty(scope: CaptureScope, parameter: Node): boolean {
  if (!admit(scope, "edges")) return false;
  const ast = scope.checked.ast;
  const constructor = ast.parent(parameter);
  if (ast.kindName(constructor) !== "KindConstructor" || !admit(scope, "edges")) return false;
  const owner = ast.kindName(ast.parent(constructor));
  if (owner !== "KindClassDeclaration" && owner !== "KindClassExpression") return false;
  if (!admit(scope, "edges")) return false;
  const modifiers = ast.modifiers(parameter);
  for (let index = 0; index < modifiers.length; index += 1) {
    if (!admit(scope, "edges")) return false;
    switch (ast.kindName(modifiers[index])) {
      case "KindPublicKeyword": case "KindProtectedKeyword": case "KindPrivateKeyword":
      case "KindReadonlyKeyword": case "KindOverrideKeyword": return true;
    }
  }
  return false;
}

interface PrimitiveFieldSource {
  readonly annotation: Node;
  readonly present: Type;
  readonly optional: Type | null;
}

function primitiveFieldSource(scope: CaptureScope, property: TypePropertyHeader, declaration: Node, selected: Type | undefined): PrimitiveFieldSource | null {
  if (!scope.sourcePrimitiveFacts || selected === undefined || property.rootSymbols.length !== 1
    || !admit(scope, "edges")) return null;
  const checker = scope.checker;
  const root = property.rootSymbols[0];
  if (root === undefined || checker.getSymbolValueDeclaration(root) !== declaration) return null;
  const declarations = checker.getSymbolDeclarations(root);
  if (declarations.length !== 1 || declarations[0] !== declaration) return null;
  const ast = scope.checked.ast;
  const kind = ast.kindName(declaration);
  if (kind === "KindParameter") {
    if (!isParameterProperty(scope, declaration)) return null;
  } else if (root !== property.symbol || kind !== "KindPropertySignature" && kind !== "KindPropertyDeclaration") return null;
  const annotation = ast.typeNode(declaration);
  if (annotation === undefined || !admit(scope, "edges")) return null;
  return primitiveFieldAnnotation(scope, annotation, selected, property.optional);
}

function primitiveFieldAnnotation(scope: CaptureScope, annotation: Node, selected: Type, optional: boolean): PrimitiveFieldSource | null {
  const ast = scope.checked.ast;
  const written = unparenthesizedType(scope, annotation);
  if (written === undefined) return null;
  const direct = scope.checked.sourceFacts.getFact(written, sourcePrimitiveFactKey);
  const syntax = ast.kindName(written);
  if (direct === undefined && syntax !== "KindIndexedAccessType" && syntax !== "KindTypeReference" && syntax !== "KindImportType" && syntax !== "KindUnionType") return null;
  const authored = sourceType(scope, { kind: "annotation", node: annotation });
  if (authored === undefined || authored.causes.length !== 0) return null;
  if (authored.type === selected && scope.shape.isUnion(selected) && !scope.shape.isBooleanLike(selected)) {
    if (!admit(scope, "edges")) return null;
    const present = scope.shape.getNonNullableType(selected);
    if (present === undefined || present === selected || !scope.shape.isNumberLike(present) && !scope.shape.isBigIntLike(present)) return null;
    const union = syntax === "KindUnionType" ? written : syntax === "KindTypeReference"
      ? selectedAliasAnnotation(scope, written, selected, target => ast.kindName(target) === "KindUnionType" ? target : undefined) : undefined;
    if (union === undefined) return null;
    const arms = authoredCompoundArms(scope, selected, union, "direct", () => scope.shape.getUnionOrIntersectionTypes(selected));
    if (arms === null || !admit(scope, "edges")) return null;
    const source = arms.sources.get(present);
    return source === undefined || !("Kind" in source) ? null : { annotation: source, present, optional: selected };
  }
  const source = direct !== undefined ? written : indexedMarkerSite(scope, authored)
    ?? (syntax === "KindTypeReference" && (scope.shape.isNumberLike(authored.type) || scope.shape.isBigIntLike(authored.type))
      ? written : undefined);
  if (source === undefined) return null;
  if (authored.type === selected) return { annotation: source, present: authored.type, optional: null };
  if (!optional) return null;
  const union = undefinedUnionArms(scope, selected);
  return union?.value === authored.type ? { annotation: source, present: authored.type, optional: selected } : null;
}

function captureFieldSource(field: PrimitiveFieldSource | null, selected: Type | undefined):
  { readonly annotation: Node | null; readonly arm: UnionArmUse | null } | null {
  if (field !== null && selected === field.present) return { annotation: field.annotation, arm: null };
  if (field !== null && selected === field.optional)
    return { annotation: null, arm: { kind: "union-arm", type: field.present, source: field.annotation } };
  return null;
}

function primitiveAccessorAnnotation(scope: CaptureScope, declaration: Node | undefined, selected: Type | undefined,
  role: "getter" | "setter"): Node | null {
  if (!scope.sourcePrimitiveFacts || declaration === undefined || selected === undefined || !admit(scope, "edges")) return null;
  const ast = scope.checked.ast;
  const expected = role === "getter" ? "KindGetAccessor" : "KindSetAccessor";
  if (ast.kindName(declaration) !== expected) return null;
  let subject = declaration;
  if (role === "setter") {
    if (!admit(scope, "edges")) return null;
    const parameters = ast.parameters(declaration);
    const parameter = parameters.length === 1 ? parameters[0] : undefined;
    if (parameter === undefined) return null;
    subject = parameter;
  }
  const annotation = ast.typeNode(subject);
  if (annotation === undefined || !admit(scope, "edges") || scope.checked.sourceFacts.getFact(annotation, sourcePrimitiveFactKey) === undefined)
    return null;
  const confirmed = sourceType(scope, { kind: "annotation", node: annotation });
  return confirmed?.type === selected && confirmed.causes.length === 0 ? annotation : null;
}

function tupleBindingSource(scope: CaptureScope, leaf: Node, enclosing: Node, destination: Type,
  role: "annotation" | "value"): TupleBindingRead | null {
  const ast = scope.checked.ast;
  if (!admit(scope, "facts")) return null;
  const path: number[] = [];
  let element = leaf;
  let pattern = enclosing;
  for (;;) {
    if (!admit(scope, "edges")) return null;
    const binding = ast.as.AsBindingElement(element);
    if (ast.kindName(pattern) !== "KindArrayBindingPattern" || binding === undefined
      || binding.Initializer !== undefined || binding.PropertyName !== undefined || binding.DotDotDotToken !== undefined) return null;
    const elements = ast.as.AsBindingPattern(pattern)?.Elements?.Nodes;
    if (elements === undefined) return null;
    let ordinal = 0;
    for (; ordinal < elements.length; ordinal += 1) {
      if (!admit(scope, "edges")) return null;
      if (elements[ordinal] === element) break;
    }
    if (ordinal === elements.length || !admit(scope, "facts")) return null;
    path.push(ordinal);
    const owner = ast.parent(pattern);
    if (owner !== undefined && ast.kindName(owner) === "KindVariableDeclaration") {
      const variable = ast.as.AsVariableDeclaration(owner);
      if (variable?.name !== pattern) return null;
      let type: Type;
      let annotation: Node | undefined;
      let literal: LiteralTupleUse | null = null;
      let projected: boolean;
      if (variable.Initializer === undefined) {
        if (role !== "value") return null;
        const selected = indexedTupleBindingSource(scope, owner);
        if (selected === null) return null;
        type = selected;
        projected = true;
      } else {
        const written = variable.Type;
        const receiver = written === undefined
          ? sourceType(scope, { kind: "expression", node: variable.Initializer })
          : sourceType(scope, { kind: "annotation", node: written });
        if (receiver === undefined || receiver.causes.length !== 0) return null;
        type = receiver.type;
        const initializer = written === undefined && role === "value" ? unparenthesizedTupleValue(scope, variable.Initializer) : variable.Initializer;
        const read = written ?? valueTupleRead(scope, initializer, receiver);
        if (scope.meter.refusal !== null) return null;
        annotation = read !== null && "Kind" in read ? read : undefined;
        literal = role === "value" && read !== null && !("Kind" in read) && read.kind === "literal-tuple" ? read : null;
        projected = role === "value" && read !== null && !("Kind" in read) && read.kind === "projected-operand" && read.type === type;
        if (role === "value" && read === null && initializer !== undefined && ast.kindName(initializer) === "KindArrayLiteralExpression"
          && scope.shape.isTuple(receiver.type)) literal = retainTupleLiteral(scope, initializer, initializer, receiver.type);
      }
      for (let depth = path.length - 1; depth >= 0; depth -= 1) {
        const syntax = literal === null && !projected ? tupleLayoutOf(scope, type, annotation) : undefined;
        const source = syntax?.source;
        if (source === undefined && literal === null && !projected || !admit(scope, "edges")) return null;
        const tuple = scope.shape.getTupleInfo(type);
        const selected = path[depth];
        if (tuple === undefined || selected === undefined) return null;
        const slot = tuple.elements[selected];
        if (slot?.elementKind !== "required" || slot.declaration !== undefined) return null;
        if (source !== undefined) {
          if (syntax === undefined || syntax.readonly !== tuple.readonly || syntax.elements.length !== tuple.elements.length) return null;
          annotation = aliasSlotAnnotation(scope, syntax, syntax.elements[selected]);
          if (annotation === undefined) return null;
        } else if (literal !== null) {
          if (!admit(scope, "edges")) return null;
          const elements = ast.as.AsArrayLiteralExpression(literal.expression)?.Elements?.Nodes;
          if (literal.original !== type || elements?.length !== tuple.elements.length || !admit(scope, "edges")) return null;
          const operand = elements[selected];
          if (operand === undefined || ast.parent(operand) !== literal.expression || !scope.shape.isTuple(slot.type)) return null;
          const value = sourceType(scope, { kind: "expression", node: operand });
          if (value?.type !== slot.type || value.causes.length !== 0) return null;
          const unwrapped = unparenthesizedTupleValue(scope, operand);
          if (unwrapped === undefined) return null;
          const next = ast.kindName(unwrapped) === "KindArrayLiteralExpression"
            ? retainTupleLiteral(scope, operand, unwrapped, slot.type) : valueTupleRead(scope, unwrapped, value);
          annotation = next !== null && "Kind" in next ? next : undefined;
          literal = next !== null && !("Kind" in next) && next.kind === "literal-tuple" ? next : null;
          projected = next !== null && !("Kind" in next) && next.kind === "projected-operand" && next.type === slot.type;
          if (annotation === undefined && literal === null && !projected) return null;
        }
        type = slot.type;
      }
      if (type === destination) {
        if (!projected) return annotation ?? literal;
        return admit(scope, "facts") ? { kind: "projected-operand", role: "binding-tuple-slot", type } : null;
      }
      if (literal === null || !admit(scope, "edges")
        || scope.shape.getTypeReferenceTarget(type) !== scope.shape.getTypeReferenceTarget(destination)) return null;
      return literal;
    }
    if (owner === undefined || ast.kindName(owner) !== "KindBindingElement" || ast.name(owner) !== pattern) return null;
    const parent = ast.parent(owner);
    if (parent === undefined) return null;
    element = owner;
    pattern = parent;
  }
}

function primitiveBindingSource(scope: CaptureScope, element: Node, pattern: Node, name: Node, checked: ResolvedSourceTypeInfo | undefined) {
  const ast = scope.checked.ast;
  if (!scope.sourcePrimitiveFacts || checked === undefined || checked.causes.length !== 0 || !admit(scope, "edges")) return null;
  const kind = ast.kindName(pattern);
  if (kind === "KindArrayBindingPattern") {
    const annotation = tupleBindingSource(scope, element, pattern, checked.type, "annotation");
    return annotation === null || !("Kind" in annotation) ? null : { annotation, arm: null };
  }
  if (kind !== "KindObjectBindingPattern") return null;
  const owner = ast.parent(pattern);
  const variable = ast.kindName(owner) === "KindVariableDeclaration" ? ast.as.AsVariableDeclaration(owner) : undefined;
  const binding = ast.as.AsBindingElement(element);
  if (variable?.name !== pattern || variable.Initializer === undefined || binding === undefined || binding.DotDotDotToken !== undefined)
    return null;
  const key = scope.checker.getEffectivePropertyName(binding.PropertyName ?? name);
  if (key?.kind !== "string") return null;
  const receiver = sourceType(scope, { kind: "expression", node: variable.Initializer });
  if (receiver === undefined || receiver.causes.length !== 0) return null;
  const inventory = scope.shape.getStructuredInventory(receiver.type, nativeCaptureAdmission(scope));
  if (inventory.kind !== "complete") return null;
  const properties = inventory.value.properties;
  for (;;) {
    const reached = properties.next();
    if (reached.kind !== "complete" || reached.value === null) return null;
    const property = reached.value;
    if (!admit(scope, "edges", key.name.length + property.name.length)) return null;
    if (key.name !== property.name) continue;
    const primary = scope.checker.getSymbolValueDeclaration(property.symbol);
    const field = primary === undefined ? null : primitiveFieldSource(scope, property, primary, property.type);
    if (field === null || binding.Initializer !== undefined && checked.type !== field.present) return null;
    return captureFieldSource(field, checked.type);
  }
}

function spreadLiteralOwner(scope: CaptureScope, literal: Node): RawNodeRef | null {
  if (!admit(scope, "edges")) return null;
  const elements = scope.checked.ast.as.AsObjectLiteralExpression(literal)?.Properties?.Nodes;
  if (elements === undefined) return null;
  for (let index = 0; index < elements.length; ++index) {
    if (!admit(scope, "edges")) return null;
    const element = elements[index];
    if (element !== undefined && scope.checked.ast.kindName(element) === "KindSpreadAssignment")
      return referenceTo(scope, scope.program, literal);
  }
  return null;
}

function capturedSpreadMember(scope: CaptureScope, property: TypePropertyInfo, owner: RawNodeRef, component: RawComponentId,
  readType: (type: Type, step: RawComponentStep, use?: BindingUse | null, source?: Node) => RawTypeId | null): RawMember | null {
  if (!admit(scope, "edges")) return null;
  const roots = property.rootSymbols;
  const root = roots.length === 1 ? roots[0] : undefined;
  const declaration = root === undefined ? undefined : scope.checker.getSymbolValueDeclaration(root);
  const key = declaration === undefined ? null : capturedInventoryKey(scope, declaration);
  if (scope.meter.refusal !== null) return null;
  if (key?.kind !== "text" || !admit(scope, "edges", key.value.length + property.name.length)) {
    if (scope.meter.refusal !== null) return null;
    throw new TypeError("front: a spread result needs its selected property key and source storage");
  }
  if (key.value !== property.name || declaration === undefined)
    throw new TypeError("front: a spread result key must match its selected source property");
  const annotation = scope.checked.ast.typeNode(declaration);
  const native = !scope.sourcePrimitiveFacts || annotation === undefined ? null
    : captureFieldSource(primitiveFieldAnnotation(scope, annotation, property.type, property.optional), property.type);
  if (scope.meter.refusal !== null || !admit(scope, "facts", 2)) return null;
  const readOrigin: Extract<RawMemberOrigin, { readonly kind: "spread" }> =
    { kind: "spread", declaration: owner, key, source: component, access: "read" };
  const origins: RawMemberOrigin[] = [readOrigin];
  const read = readType(property.type, readOrigin, native?.arm, native?.annotation ?? undefined);
  if (read === null) return null;
  let write: RawTypeId | null = null;
  if (!property.readonly) {
    if (!admit(scope, "facts")) return null;
    const writeOrigin: Extract<RawMemberOrigin, { readonly kind: "spread" }> = { ...readOrigin, access: "write" };
    write = readType(property.type, writeOrigin, native?.arm, native?.annotation ?? undefined);
    if (write === null) return null;
    origins.push(writeOrigin);
  }
  return { name: property.name, key, origins, declarations: [], getters: [], setters: [], readKind: "property",
    optional: property.optional, readonly: property.readonly, read: available(read), write: available(write) };
}

function capturedMembers(scope: CaptureScope, type: Type, properties: TypePropertyInventory<Diagnostic>, literal: Node | undefined,
  task: TypeCapture, receiver: ReceiverUse | null, classSlots: ReadonlyMap<Type, ClassSlotUse> | null,
  selection: PendingMappedMember | undefined): readonly RawMember[] | null {
  const { position } = task;
  const parent = scope.tables.components[position];
  if (parent === undefined) return throwInvariant(invariant("A member inventory requires its actual captured source component."));
  const members: RawMember[] = [];
  let mapped: MappedOwner | null = null;
  let copiedOwner: RawNodeRef | null | undefined;
  let mappedUse: Node | undefined;
  while (true) {
    const selected = properties.next();
    if (selected.kind === "refused") {
      if (selected.stop !== scope.meter.refusal)
        return throwInvariant(invariant("An admitted property scan retains its actual first capture refusal."));
      return null;
    }
    if (selected.kind === "unavailable") return throwInvariant(invariant("An admitted property retains its actual owning checker."));
    const property = selected.value;
    if (property === null) break;
    if (!admit(scope, "facts")) return null;
    const readType = (type: Type, step: RawComponentStep, use: BindingUse | null = null, typeSource?: Node,
      authored: OriginalTypeUse | null = null): RawTypeId | null =>
      rawType(scope, () => withoutTypeCause(type, typeSource), appendComponent(scope, parent, step), authored, use);
    if (literal !== undefined) {
      if (!admit(scope, "edges")) return null;
      const declaration = scope.checker.getSymbolValueDeclaration(property.symbol);
      if (declaration === undefined || scope.checked.ast.parent(declaration) !== literal) {
        if (copiedOwner === undefined) copiedOwner = spreadLiteralOwner(scope, literal);
        if (scope.meter.refusal !== null) return null;
        if (copiedOwner !== null) {
          const member = capturedSpreadMember(scope, property, copiedOwner, position, readType);
          if (member === null) return null;
          members.push(member);
          continue;
        }
      }
    }
    if (property.mapped !== undefined) {
      if (mapped === null) {
        mapped = mappedOwner(scope, type, property.mapped.declaration);
        if (mapped === null) return null;
        mappedUse = task.originalUse === null ? task.answer.typeSource : admittedTypeUse(scope, task.originalUse);
        if (scope.sourcePrimitiveFacts && mappedUse === undefined && parent.path === null && admit(scope, "edges")) {
          const root = admittedTypeUse(scope, parent.root);
          if (scope.checked.ast.kindName(root) === "KindIdentifier") {
            const symbol = scope.checker.getSymbolAtLocation(root);
            mappedUse = qualifiedStorageAnnotation(scope, scope.checker.getSymbolValueDeclaration(symbol), task.answer) ?? undefined;
          }
        }
      }
      const field = mappedValueSource(scope, property, type, mappedUse);
      if (scope.meter.refusal !== null) return null;
      const member = capturedMappedMember(scope, property, mapped, position, field, readType);
      if (member === null) return null;
      if (selection !== undefined && selection.member === null) {
        if (!admit(scope, "edges")) return null;
        if (property.symbol === selection.symbol) {
          selection.member = members.length;
          selection.field = field;
        }
      }
      members.push(member);
      continue;
    }
    const primary = scope.checker.getSymbolValueDeclaration(property.symbol);
    if (primary === undefined) {
      if (property.classPrototype !== undefined) {
        if (!admit(scope, "edges")) return null;
        const declaration = referenceTo(scope, scope.program, property.classPrototype);
        if (scope.meter.refusal !== null) return null;
        if (declaration === null) return throwInvariant(invariant("A class prototype requires its actual admitted class."));
        const read = readType(property.type, { kind: "class-prototype", declaration });
        if (read === null) return null;
        members.push({ name: property.name, key: { kind: "text", value: property.name },
          origins: [{ kind: "class-prototype", declaration, facet: "value" }],
          declarations: [], getters: [], setters: [], optional: property.optional, readonly: property.readonly,
          read: available(read), write: notProvided(), readKind: "class-prototype" });
        continue;
      }
      const pattern = property.bindingPattern;
      if (pattern !== undefined) {
        if (!admit(scope, "edges")) return null;
        const ast = scope.checked.ast;
        if (ast.kindName(pattern.element) !== "KindBindingElement"
          || ast.kindName(ast.parent(pattern.element)) !== "KindObjectBindingPattern"
          || property.rootSymbols.length !== 1 || property.rootSymbols[0] !== property.symbol)
          return throwInvariant(invariant("A contextual member requires its original synthetic binding element."));
        const text = scope.shape.getStringLiteralTypeValue(pattern.keyType);
        let key: RawComputedMemberKey;
        if (text !== undefined) key = { kind: "text", value: text };
        else {
          if (!admit(scope, "edges")) return null;
          const propertyName = ast.as.AsBindingElement(pattern.element)?.PropertyName;
          const selected = capturedPropertyKey(scope, propertyName, pattern.keyType);
          if (scope.meter.refusal !== null) return null;
          if (selected?.kind !== "numeric" || ast.kindName(propertyName) !== "KindNumericLiteral")
            throw new TypeError("front: a contextual binding member requires its actual selected static key");
          key = selected;
        }
        const occurrence = referenceTo(scope, scope.program, pattern.element);
        if (scope.meter.refusal !== null) return null;
        if (occurrence === null) return throwInvariant(invariant("A contextual member requires its admitted binding occurrence."));
        let tuple: BindingPatternTuple | null = null;
        if (task.contextual && scope.shape.isTuple(property.type)) {
          if (!admit(scope, "edges")) return null;
          const initializer = admittedTypeUse(scope, parent.root);
          const declaration = ast.as.AsVariableDeclaration(ast.parent(initializer));
          const owner = ast.parent(pattern.element);
          const element = ast.as.AsBindingElement(pattern.element);
          if (task.answer.type !== type || task.answer.causes.length !== 0 || parent.path !== null
            || initializer === undefined || declaration?.Initializer !== initializer || declaration.Type !== undefined || declaration.name !== owner)
            return throwInvariant(invariant("A contextual member must belong to its actual checked binding source."));
          if (element?.name === undefined || ast.kindName(element.name) !== "KindArrayBindingPattern")
            return throwInvariant(invariant("An inferred tuple member must retain its actual tuple binding pattern."));
          if (!admit(scope, "facts")) return null;
          tuple = { kind: "binding-pattern-tuple", pattern: element.name, original: property.type };
        }
        const origins: Extract<RawMemberOrigin, { readonly kind: "source-member" }>[] = [];
        const accessType = (access: "read" | "write"): RawTypeId | null => {
          if (!admit(scope, "facts")) return null;
          const origin: Extract<RawMemberOrigin, { readonly kind: "source-member" }> = { kind: "source-member", occurrence, access };
          const selected = readType(property.type, origin, tuple);
          if (selected !== null) origins.push(origin);
          return selected;
        };
        const read = accessType("read");
        if (read === null) return null;
        const write = property.readonly ? null : accessType("write");
        if (!property.readonly && write === null) return null;
        members.push({ key, name: text ?? property.name, origins,
          declarations: [], getters: [], setters: [], optional: property.optional, readonly: property.readonly,
          read: available(read), write: available(write), readKind: "property" });
        continue;
      }
      const symbol = property.intrinsicOrigin;
      if (symbol === undefined)
        throw new TypeError("front: a property without an actual source value declaration requires its original synthetic member association");
      if (!admit(scope, "facts")) return null;
      const read = readType(property.type, { kind: "intrinsic-member", symbol, access: "read" });
      if (read === null) return null;
      const origins: RawMemberOrigin[] = [{ kind: "intrinsic", symbol, access: "read" }];
      let write: RawTypeId | null = null;
      if (!property.readonly) {
        if (!admit(scope, "facts")) return null;
        write = readType(property.type, { kind: "intrinsic-member", symbol, access: "write" });
        if (write === null) return null;
        origins.push({ kind: "intrinsic", symbol, access: "write" });
      }
      members.push({ key: { kind: "text", value: property.name }, name: property.name, origins,
        declarations: [], getters: [], setters: [], optional: property.optional, readonly: property.readonly,
        read: available(read), write: available(write), readKind: "property" });
      continue;
    }
    const captured = capturedDeclaredMember(scope, property, primary);
    if (captured === null) return null;
    const { header, origin, getter, setter } = captured;
    const use: BindingUse | null = receiver === null ? null
      : header.readKind === "method" ? { kind: "member", receiver, declarations: captured.declarations }
      : header.readKind === "property" && header.declarations.length === 1 &&
        directReceiverRecurrence(scope, receiver, property.type, primary) ? receiver : null;
    if (scope.meter.refusal !== null) return null;
    const step = (declaration: RawNodeRef, access: "read" | "write"): RawComponentStep =>
      sourcePropertyKind(scope.checked.ast.kindName(primary))
        ? { kind: "source-member", occurrence: declaration, access } : { kind: "member", declaration, access };
    const primitive = use === null && header.readKind === "property" ? primitiveFieldSource(scope, property, primary, property.type) : null;
    if (scope.meter.refusal !== null) return null;
    const field = captureFieldSource(primitive, property.type);
    let authored = header.getters.length === 1 ? primitiveAccessorAnnotation(scope, getter, property.type, "getter") : null;
    const syntax = property.typeSource;
    if (use === null && field === null && header.readKind === "property" && syntax !== undefined
      && scope.shape.isTuple(property.type)) {
      if (!admit(scope, "edges")) return null;
      const ast = scope.checked.ast;
      if (header.declarations.length === 1 && property.rootSymbols.length === 1 && property.rootSymbols[0] === property.symbol
        && ast.kindName(primary) === "KindPropertySignature" && ast.typeNode(primary) === syntax) {
        const annotation = sourceType(scope, { kind: "annotation", node: syntax });
        if (scope.meter.refusal !== null) return null;
        if (annotation?.type === property.type && annotation.causes.length === 0) authored = syntax;
      }
    }
    const readUse = use ?? field?.arm ?? (classSlots === null || header.readKind !== "property" ? null
      : selectedClassSlot(scope, classSlots, property.type, header.optional));
    if (scope.meter.refusal !== null) return null;
    const read = readType(property.type, step(origin, "read"), readUse, field?.annotation ?? syntax, authored);
    if (read === null) return null;
    let write: RawTypeId | null = null;
    if (!property.readonly) {
      let type = property.type;
      let declaration = origin;
      if (setter !== undefined) {
        if (!admit(scope, "edges")) return null;
        const signature = scope.shape.getDeclarationSignatureInfo(setter);
        const parameter = signature?.parameters[0];
        if (signature === undefined || signature.parameters.length !== 1 || parameter === undefined)
          throw new TypeError("front: an accessor write requires its actual selected setter parameter type");
        type = parameter.type;
        declaration = header.setters[0] ?? throwInvariant(invariant("A selected setter retains its actual captured source declaration."));
      } else if (header.getters.length !== 0) throw new TypeError("front: a writable accessor requires its actual setter association");
      const sameType = setter === undefined && type === property.type;
      const authoredWrite = header.setters.length === 1 ? primitiveAccessorAnnotation(scope, setter, type, "setter") : null;
      if (scope.meter.refusal !== null) return null;
      write = readType(type, step(declaration, "write"), sameType ? readUse : null,
        sameType ? field?.annotation ?? syntax : undefined, sameType ? authored : authoredWrite);
      if (write === null) return null;
    }
    members.push({ ...header, read: available(read), write: available(write) });
  }
  return members;
}

function selectedClassSlot(scope: CaptureScope, slots: ReadonlyMap<Type, ClassSlotUse>, selected: Type, optional: boolean): ClassSlotUse | null {
  if (!admit(scope, "edges")) return null;
  const direct = slots.get(selected);
  if (direct !== undefined) return direct;
  const present = optional ? undefinedUnionArms(scope, selected)?.value : undefined;
  return present === undefined ? null : slots.get(present) ?? null;
}

function admittedTypeUse(scope: CaptureScope, use: OriginalTypeUse): Node | undefined {
  if ("Kind" in use) return use;
  const ast = scope.checked.ast;
  const file = OpenedProgram.file(scope.program, use.module)?.file;
  const numbered = file === undefined ? undefined : OpenedProgram.syntax(scope.program).get(ast.getFileName(file))?.outcome;
  return numbered?.kind === "numbered" ? numbered.numbering.nodes[use.node] : undefined;
}

function forwardsReceiverArgument(scope: CaptureScope, receiver: Type, alias: CheckerSymbol, target: CheckerSymbol, argument: Type): boolean {
  if (!admit(scope, "edges") || receiver.alias?.symbol !== alias ||
    receiver.alias.typeArguments.length !== 1 || receiver.alias.typeArguments[0] !== argument) return false;
  const ast = scope.checked.ast;
  const declarations = scope.checker.getSymbolDeclarations(alias);
  const declaration = declarations[0];
  if (declarations.length !== 1 || declaration === undefined || ast.kindName(declaration) !== "KindTypeAliasDeclaration") return false;
  const parameters = ast.typeParameters(declaration);
  const parameter = parameters[0];
  const body = ast.typeNode(declaration);
  if (parameters.length !== 1 || parameter === undefined || body === undefined || ast.kindName(body) !== "KindTypeReference") return false;
  const reference = ast.as.AsTypeReferenceNode(body);
  const forwarded = reference?.TypeArguments?.Nodes[0];
  if (reference === undefined || reference.TypeArguments?.Nodes.length !== 1 || forwarded === undefined ||
    scope.checker.getSymbolAtLocation(reference.TypeName) !== target || ast.kindName(forwarded) !== "KindTypeReference") return false;
  const forwardedReference = ast.as.AsTypeReferenceNode(forwarded);
  const name = ast.name(parameter);
  if (name === undefined || forwardedReference === undefined || forwardedReference.TypeArguments !== undefined) return false;
  const binder = scope.checker.getSymbolAtLocation(name);
  return binder !== undefined && scope.checker.getSymbolAtLocation(forwardedReference.TypeName) === binder;
}

function unaryTypeReference(scope: CaptureScope, source: Node): { readonly name: Node; readonly argument: Node } | undefined {
  const ast = scope.checked.ast;
  if (ast.kindName(source) !== "KindTypeReference") return undefined;
  const reference = ast.as.AsTypeReferenceNode(source);
  const arguments_ = reference?.TypeArguments?.Nodes;
  const argument = arguments_?.length === 1 ? arguments_[0] : undefined;
  return argument === undefined || reference?.TypeName === undefined ? undefined : { name: reference.TypeName, argument };
}

function writtenApplication(scope: CaptureScope, source: Node | undefined):
  { readonly name: Node | null; readonly arguments: readonly (Node | undefined)[] } | null {
  const ast = scope.checked.ast;
  switch (ast.kindName(source)) {
    case "KindTypeReference": {
      const node = ast.as.AsTypeReferenceNode(source);
      return node?.TypeName === undefined ? null : { name: node.TypeName, arguments: node.TypeArguments?.Nodes ?? [] };
    }
    case "KindExpressionWithTypeArguments": {
      const node = ast.as.AsExpressionWithTypeArguments(source);
      return node?.Expression === undefined ? null : { name: node.Expression, arguments: node.TypeArguments?.Nodes ?? [] };
    }
    case "KindArrayType": {
      const element = ast.as.AsArrayTypeNode(source)?.ElementType;
      return element === undefined ? null : { name: null, arguments: [element] };
    }
    default: return null;
  }
}

function parameterReferenceName(scope: CaptureScope, source: Node): Node | undefined {
  const ast = scope.checked.ast;
  const reference = ast.kindName(source) === "KindTypeReference" ? ast.as.AsTypeReferenceNode(source) : undefined;
  return reference?.TypeArguments === undefined ? reference?.TypeName : undefined;
}

function receiverInput(scope: CaptureScope, source: Node): { readonly argument: Node; readonly binderName: Node; readonly name: Node | undefined } | undefined {
  const ast = scope.checked.ast;
  const reference = unaryTypeReference(scope, source);
  const argument = reference?.argument ?? (ast.kindName(source) === "KindArrayType" ? ast.as.AsArrayTypeNode(source)?.ElementType : undefined);
  const binderName = argument === undefined ? undefined : parameterReferenceName(scope, argument);
  return argument === undefined || binderName === undefined ? undefined : { argument, binderName, name: reference?.name };
}

function receiverSyntax(scope: CaptureScope, node: Node): { readonly args: readonly (Node | undefined)[]; readonly name: Node | undefined } | undefined {
  const unary = receiverInput(scope, node);
  if (unary !== undefined) return { args: [unary.argument], name: unary.name };
  const ast = scope.checked.ast;
  const reference = ast.kindName(node) === "KindTypeReference" ? ast.as.AsTypeReferenceNode(node) : undefined;
  const args = reference?.TypeArguments?.Nodes;
  return reference !== undefined && args !== undefined && args.length > 1 ? { args, name: reference.TypeName } : undefined;
}

function onlyReceiverSlot(receiver: ReceiverUse): ReceiverSlotUse | undefined {
  return receiver.slots.size === 1 ? receiver.slots.values().next().value : undefined;
}

function receiverSignatureSelector(receiver: ReceiverUse, sole: ReceiverSlotUse | undefined): { readonly binder: Node; readonly source: Node } {
  const binder = sole?.declaration ?? sole?.source ?? receiver.application;
  const source = sole?.composition?.syntax ?? (sole?.declaration === null ? receiver.application : binder);
  return { binder, source };
}

function unparenthesizedType(scope: CaptureScope, node: Node | undefined): Node | undefined {
  const ast = scope.checked.ast;
  while (node !== undefined && ast.kindName(node) === "KindParenthesizedType") {
    if (!admit(scope, "edges")) return undefined;
    node = ast.as.AsParenthesizedTypeNode(node)?.Type;
  }
  return node;
}

function writtenBracketedElement(scope: CaptureScope, source: Node): Node | undefined {
  const ast = scope.checked.ast;
  let array = unparenthesizedType(scope, source);
  if (array !== undefined && ast.kindName(array) === "KindTypeOperator" && ast.operatorKindName(array) === "KindReadonlyKeyword") {
    if (!admit(scope, "edges")) return undefined;
    array = ast.as.AsTypeOperatorNode(array)?.Type;
  }
  return array !== undefined && ast.kindName(array) === "KindArrayType"
    ? unparenthesizedType(scope, ast.as.AsArrayTypeNode(array)?.ElementType) : undefined;
}

function authoredTupleReceiver(scope: CaptureScope, type: Type, source: Node): ReceiverUse | null {
  const written = unparenthesizedType(scope, source);
  if (written === undefined) return null;
  const named = unaryTypeReference(scope, written);
  const element = named?.argument ?? writtenBracketedElement(scope, written);
  if (element === undefined || tupleSyntax(scope, element) === undefined || !admit(scope, "edges")) return null;
  const checked = sourceType(scope, { kind: "annotation", node: source });
  if (checked?.type !== type || checked.causes.length !== 0 || !admit(scope, "edges")) return null;
  const target = scope.shape.getTypeReferenceTarget(type);
  const symbol = target === undefined ? undefined : scope.checker.getTypeSymbol(target);
  if (target === undefined || symbol === undefined || named !== undefined && !bindsWrittenTypeTarget(scope, named.name, symbol)) return null;
  const slot = localTypeArgument(scope, type);
  if (slot === undefined || !scope.shape.isTuple(slot.argument) || !admit(scope, "edges")) return null;
  const selected = sourceType(scope, { kind: "annotation", node: element });
  if (selected?.type !== slot.argument || selected.causes.length !== 0 || !admit(scope, "facts")) return null;
  return { kind: "receiver", type, target: symbol, nativeTarget: target, application: source, forwardedAlias: null,
    slots: new Map([[slot.parameter, { parameter: slot.parameter, argument: slot.argument, source: element, declaration: null }]]) };
}

function restArraySyntax(scope: CaptureScope, array: Node): ComposedRestSyntax | DeclaredRestSyntax | undefined {
  const ast = scope.checked.ast;
  if (ast.kindName(array) !== "KindArrayType") return undefined;
  const formal = ast.parent(array);
  if (formal === undefined || ast.kindName(formal) !== "KindParameter") return undefined;
  const parameter = ast.as.AsParameterDeclaration(formal);
  const method = ast.parent(formal);
  const owner = method === undefined ? undefined : ast.parent(method);
  if (parameter?.Type !== array || parameter.DotDotDotToken === undefined || method === undefined ||
    ast.kindName(method) !== "KindMethodSignature" || owner === undefined || ast.kindName(owner) !== "KindInterfaceDeclaration") return undefined;
  const bracketed = ast.as.AsArrayTypeNode(array)?.ElementType;
  if (bracketed === undefined) return undefined;
  if (ast.kindName(bracketed) === "KindTypeReference") {
    const named = receiverInput(scope, bracketed);
    return named?.name === undefined ? undefined
      : { kind: "declared", array, owner, reference: bracketed, named: { ...named, name: named.name } };
  }
  if (ast.kindName(bracketed) !== "KindParenthesizedType") return undefined;
  const union = ast.as.AsParenthesizedTypeNode(bracketed)?.Type;
  if (union === undefined || ast.kindName(union) !== "KindUnionType") return undefined;
  const arms = ast.as.AsUnionTypeNode(union)?.Types?.Nodes;
  const first = arms?.[0];
  const second = arms?.[1];
  if (arms?.length !== 2 || first === undefined || second === undefined) return undefined;
  const [bare, reference] = parameterReferenceName(scope, first) === undefined ? [second, first] : [first, second];
  const bareName = parameterReferenceName(scope, bare);
  const named = receiverInput(scope, reference);
  return bareName === undefined || named?.name === undefined ? undefined
    : { kind: "composed", array, owner, union, bare, bareName, reference, named: { ...named, name: named.name } };
}

function otherUnionArm(scope: CaptureScope, union: Type, bare: Type): Type | undefined {
  if (!scope.shape.isUnion(union) || !admit(scope, "edges")) return undefined;
  const arms = scope.shape.getUnionOrIntersectionTypes(union);
  if (arms.length !== 2) return undefined;
  let matched = false;
  let other: Type | undefined;
  for (let index = 0; index < arms.length; index += 1) {
    if (!admit(scope, "edges")) return undefined;
    const arm = arms[index];
    if (arm === undefined) return undefined;
    if (arm === bare) {
      if (matched) return undefined;
      matched = true;
    } else {
      if (other !== undefined) return undefined;
      other = arm;
    }
  }
  return matched ? other : undefined;
}

function localTypeArgument(scope: CaptureScope, type: Type): TypeReferenceArgumentInfo | undefined {
  if (!scope.shape.isTypeReference(type) || !admit(scope, "edges")) return undefined;
  const inputs = scope.shape.getTypeReferenceArgumentInfos(type);
  const input = inputs?.[0];
  return inputs?.length === 1 && input?.scope === "local" ? input : undefined;
}

function composedUnionUse(scope: CaptureScope, syntax: ComposedRestSyntax, original: Type, selected: Type,
  receiver: ReceiverUse | null): ComposedUnionUse | null {
  if (!admit(scope, "edges")) return null;
  const authored = sourceType(scope, { kind: "annotation", node: syntax.union });
  if (authored?.type !== original || authored.causes.length !== 0 || !admit(scope, "edges")) return null;
  const ast = scope.checked.ast;
  const parameters = ast.typeParameters(syntax.owner);
  const declaration = parameters.length === 1 ? parameters[0] : undefined;
  const binder = declaration === undefined ? undefined : scope.checker.getSymbolAtLocation(ast.name(declaration));
  if (declaration === undefined || binder === undefined || scope.checker.getSymbolAtLocation(syntax.bareName) !== binder ||
    scope.checker.getSymbolAtLocation(syntax.named.binderName) !== binder || !admit(scope, "edges")) return null;
  const bare = sourceType(scope, { kind: "annotation", node: syntax.bare });
  const slot = receiver === null ? undefined : onlyReceiverSlot(receiver);
  if (bare === undefined || bare.causes.length !== 0 || scope.checker.getTypeSymbol(bare.type) !== binder ||
    receiver !== null && bare.type !== slot?.parameter || !admit(scope, "edges")) return null;
  const argument = sourceType(scope, { kind: "annotation", node: syntax.named.argument });
  if (argument?.type !== bare.type || argument.causes.length !== 0 || !admit(scope, "edges")) return null;
  const reference = sourceType(scope, { kind: "annotation", node: syntax.reference });
  if (reference === undefined || reference.causes.length !== 0 || !scope.shape.isTypeReference(reference.type) || !admit(scope, "edges")) return null;
  const target = scope.shape.getTypeReferenceTarget(reference.type);
  const symbol = target === undefined ? undefined : scope.checker.getTypeSymbol(target);
  const declarations = symbol === undefined ? [] : scope.checker.getSymbolDeclarations(symbol);
  const declared = declarations.length === 1 ? declarations[0] : undefined;
  if (symbol === undefined || scope.checker.getSymbolAtLocation(syntax.named.name) !== symbol ||
    declared === undefined || ast.kindName(declared) !== "KindInterfaceDeclaration") return null;
  const input = localTypeArgument(scope, reference.type);
  if (input?.argument !== bare.type || otherUnionArm(scope, original, bare.type) !== reference.type) return null;
  const selectedBare = slot?.argument ?? bare.type;
  const selectedReference = selected === original && selectedBare === bare.type ? reference.type : otherUnionArm(scope, selected, selectedBare);
  if (selectedReference === undefined || !scope.shape.isTypeReference(selectedReference) ||
    scope.shape.getTypeReferenceTarget(selectedReference) !== target) return null;
  const applied = selectedReference === reference.type ? input : localTypeArgument(scope, selectedReference);
  if (applied?.parameter !== input.parameter || applied.argument !== selectedBare || !admit(scope, "facts")) return null;
  const source = slot?.source ?? syntax.bare;
  return { kind: "composed-union", syntax: syntax.union, type: selected, bare: selectedBare, source, declaration: slot?.declaration ?? declaration,
    reference: selectedReference, argument: { kind: "declared-arguments", slots: new Map([[applied.parameter,
      { authored: syntax.named.argument, selected: receiver === null ? syntax.named.argument : source, argument: selectedBare }]]) } };
}

function declaredRestArgument(scope: CaptureScope, syntax: DeclaredRestSyntax, original: Type, selected: Type,
  receiver: ReceiverUse | null): DeclaredArgumentsUse | null {
  const bound = receiver === null ? undefined : onlyReceiverSlot(receiver);
  if (bound?.declaration !== null || original.alias !== undefined || selected.alias !== undefined ||
    !scope.shape.isTuple(bound.argument) || !admit(scope, "edges")) return null;
  const written = sourceType(scope, { kind: "annotation", node: syntax.reference });
  if (written?.type !== original || written.causes.length !== 0 || !admit(scope, "edges")) return null;
  const target = scope.shape.getTypeReferenceTarget(original);
  if (target === undefined || !admit(scope, "edges") || scope.shape.getTypeReferenceTarget(selected) !== target) return null;
  if (!admit(scope, "edges")) return null;
  const symbol = scope.checker.getTypeSymbol(target);
  if (symbol === undefined || scope.checker.getSymbolAtLocation(syntax.named.name) !== symbol) return null;
  const declarations = scope.checker.getSymbolDeclarations(symbol);
  const declaration = declarations.length === 1 ? declarations[0] : undefined;
  if (declaration === undefined || scope.checked.ast.kindName(declaration) !== "KindInterfaceDeclaration") return null;
  const input = localTypeArgument(scope, original);
  if (input?.argument !== bound.parameter) return null;
  const output = localTypeArgument(scope, selected);
  if (output?.parameter !== input.parameter || output.argument !== bound.argument || !admit(scope, "edges")) return null;
  const source = directBinderSource(scope, bound, syntax.named.argument, scope.checker.getSymbolAtLocation(syntax.named.binderName));
  return source === undefined || !admit(scope, "facts") ? null : { kind: "declared-arguments", slots: new Map([[output.parameter,
    { authored: syntax.named.argument, selected: source, argument: output.argument }]]) };
}

function restBindingUse(scope: CaptureScope, syntax: ComposedRestSyntax | DeclaredRestSyntax, original: Type, selected: Type,
  receiver: ReceiverUse | null): ReceiverUse | DeclaredRestUse | null {
  if (syntax.kind === "declared" && (original.alias !== undefined || selected.alias !== undefined)) return null;
  const input = localTypeArgument(scope, original);
  if (input === undefined || !scope.shape.isTypeReference(selected) || !admit(scope, "edges")) return null;
  const authored = sourceType(scope, { kind: "annotation", node: syntax.array });
  if (authored?.type !== original || authored.causes.length !== 0) return null;
  const target = scope.shape.getTypeReferenceTarget(original);
  if (target === undefined || syntax.kind === "declared" && !admit(scope, "edges") || scope.shape.getTypeReferenceTarget(selected) !== target) return null;
  const output = original === selected ? input : localTypeArgument(scope, selected);
  if (output?.parameter !== input.parameter) return null;
  if (syntax.kind === "declared") {
    const argument = declaredRestArgument(scope, syntax, input.argument, output.argument, receiver);
    return argument === null || !admit(scope, "facts") ? null
      : { kind: "declared-rest", type: selected, nativeTarget: target, slot: output, element: syntax.reference, argument };
  }
  const symbol = scope.checker.getTypeSymbol(target);
  if (symbol === undefined) return null;
  const composition = composedUnionUse(scope, syntax, input.argument, output.argument, receiver);
  if (composition === null || !admit(scope, "facts")) return null;
  return { kind: "receiver", type: selected, target: symbol, nativeTarget: target, application: syntax.array, forwardedAlias: null,
    slots: new Map([[output.parameter, { source: composition.source, declaration: composition.declaration,
      parameter: output.parameter, argument: output.argument, composition }]]) };
}

function authoredComposedUnion(scope: CaptureScope, type: Type, use: OriginalTypeUse): ComposedUnionUse | null {
  const ast = scope.checked.ast;
  const source = admittedTypeUse(scope, use);
  if (source === undefined) return null;
  const parent = ast.kindName(source) === "KindUnionType" ? ast.parent(source) : source;
  const array = parent === undefined ? undefined : ast.parent(parent);
  const syntax = array === undefined ? undefined : restArraySyntax(scope, array);
  return syntax?.kind === "composed" && ast.as.AsArrayTypeNode(syntax.array)?.ElementType === parent
    && (syntax.union === source || parent === source) ? composedUnionUse(scope, syntax, type, type, null) : null;
}
interface AliasSlotLayout {
  readonly source: Node;
  readonly aliasDeclaration?: Node;
}

interface WrittenTuple extends AliasSlotLayout {
  readonly elements: readonly (Node | undefined)[];
  readonly readonly: boolean;
}

function tupleSyntax(scope: CaptureScope, source: Node): WrittenTuple | undefined {
  const ast = scope.checked.ast;
  const written = unparenthesizedType(scope, source);
  const readonlyOperator = (node: Node | undefined): boolean =>
    node !== undefined && ast.kindName(node) === "KindTypeOperator" && ast.operatorKindName(node) === "KindReadonlyKeyword";
  const tuple = readonlyOperator(written) ? ast.as.AsTypeOperatorNode(written)?.Type : written;
  if (tuple === undefined || ast.kindName(tuple) !== "KindTupleType") return undefined;
  const elements = ast.as.AsTupleTypeNode(tuple)?.Elements?.Nodes;
  return elements === undefined ? undefined : { source, elements, readonly: readonlyOperator(ast.parent(tuple)) };
}

function tupleReference(scope: CaptureScope, source: Node): { readonly name: Node; readonly argument: Node } | undefined {
  const syntax = unaryTypeReference(scope, source);
  return syntax === undefined || tupleSyntax(scope, syntax.argument) === undefined ? undefined : syntax;
}

function receiverBindingUse(scope: CaptureScope, type: Type, use: OriginalTypeUse | null): ReceiverUse | null {
  if (use === null) return null;
  const source = admittedTypeUse(scope, use);
  if (source === undefined) return throwInvariant(invariant("An authored type occurrence must retain its actual numbered checker node."));
  const syntax = receiverSyntax(scope, source);
  if (syntax === undefined) {
    const rest = restArraySyntax(scope, source);
    const composed = rest?.kind === "composed" ? restBindingUse(scope, rest, type, type, null) : null;
    return rest?.kind !== "composed" ? authoredTupleReceiver(scope, type, source) : composed?.kind === "receiver" ? composed : null;
  }
  if (!admit(scope, "edges")) return null;
  const target = scope.shape.getTypeReferenceTarget(type);
  if (target === undefined) return null;
  const targetSymbol = scope.checker.getTypeSymbol(target);
  if (targetSymbol === undefined) return null;
  const infos = scope.shape.getTypeReferenceArgumentInfos(type);
  const input = infos?.[0];
  if (infos === undefined || infos.length !== syntax.args.length) return null;
  if ("Kind" in use) {
    const answer = sourceType(scope, { kind: "annotation", node: source });
    if (answer?.type !== type || answer.causes.length !== 0) return null;
  }
  let forwardedAlias: CheckerSymbol | null = null;
  if (syntax.name !== undefined) {
    const selected = scope.checker.getSymbolAtLocation(syntax.name);
    if (selected === undefined) return null;
    if (selected !== targetSymbol) {
      if (infos.length !== 1 || input?.scope !== "local" ||
        !forwardsReceiverArgument(scope, type, selected, targetSymbol, input.argument)) return null;
      forwardedAlias = selected;
    }
  }
  const slots = new Map<Type, ReceiverSlotUse>();
  for (let index = 0; index < infos.length; index += 1) {
    if (!admit(scope, "edges")) return null;
    const selected = infos[index];
    const written = syntax.args[index];
    if (selected?.scope !== "local" || written === undefined || parameterReferenceName(scope, written) === undefined) return null;
    const answer = sourceType(scope, { kind: "annotation", node: written });
    if (answer?.type !== selected.argument || answer.causes.length !== 0) return null;
    const symbol = scope.checker.getTypeSymbol(selected.argument);
    const declarations = scope.checker.getSymbolDeclarations(symbol);
    if (symbol === undefined || declarations.length <= 1) return null;
    const declaration = selectMergedParameter(scope, symbol, declarations, written);
    if (declaration === undefined || slots.has(selected.parameter)) return null;
    slots.set(selected.parameter, { parameter: selected.parameter, argument: selected.argument, source: written, declaration });
  }
  return { kind: "receiver", type, target: targetSymbol, nativeTarget: target, application: source, forwardedAlias, slots };
}

function directReceiverSource(scope: CaptureScope, receiver: ReceiverUse, typeNode: Node): Type | undefined {
  const syntax = receiverSyntax(scope, typeNode);
  if (syntax === undefined || !admit(scope, "edges") ||
    (syntax.name !== undefined && scope.checker.getSymbolAtLocation(syntax.name) !== receiver.target)) return undefined;
  const original = sourceType(scope, { kind: "annotation", node: typeNode });
  if (original === undefined || original.causes.length !== 0 || scope.shape.getTypeReferenceTarget(original.type) !== receiver.nativeTarget) return undefined;
  const inputs = scope.shape.getTypeReferenceArgumentInfos(original.type);
  if (inputs === undefined || inputs.length !== receiver.slots.size || syntax.args.length !== inputs.length) return undefined;
  for (let index = 0; index < inputs.length; index += 1) {
    if (!admit(scope, "edges")) return undefined;
    const input = inputs[index];
    const node = syntax.args[index];
    if (input?.scope !== "local" || node === undefined || !receiver.slots.has(input.parameter)
      || input.argument !== input.parameter) return undefined;
    const name = parameterReferenceName(scope, node);
    const symbol = scope.checker.getTypeSymbol(input.parameter);
    if (name === undefined || symbol === undefined || scope.checker.getSymbolAtLocation(name) !== symbol) return undefined;
    const argument = sourceType(scope, { kind: "annotation", node });
    if (argument?.type !== input.parameter || argument.causes.length !== 0) return undefined;
  }
  return original.type;
}

function directReceiverRecurrence(scope: CaptureScope, receiver: ReceiverUse, selected: Type, declaration: Node): boolean {
  if (selected !== receiver.type || !admit(scope, "edges")) return false;
  const ast = scope.checked.ast;
  if (ast.kindName(declaration) !== "KindPropertySignature") return false;
  const owner = ast.parent(declaration);
  if (owner === undefined || ast.kindName(owner) !== "KindInterfaceDeclaration" ||
    scope.checker.getSymbolAtLocation(ast.name(owner)) !== receiver.target) return false;
  const typeNode = ast.typeNode(declaration);
  return typeNode !== undefined && directReceiverSource(scope, receiver, typeNode) !== undefined;
}

function writtenForwardedOperand(scope: CaptureScope, type: Type, syntax: Node | undefined, role: "binder" | "union"): Node | undefined {
  const ast = scope.checked.ast;
  let current = syntax;
  while (current !== undefined) {
    const kind = ast.kindName(current);
    if (kind === "KindThisType" && role === "binder" || kind === "KindUnionType" && role === "union") return current;
    if (kind !== "KindTypeReference") return undefined;
    const reference = ast.as.AsTypeReferenceNode(current);
    if (reference?.TypeName === undefined) return undefined;
    const arguments_ = reference.TypeArguments?.Nodes;
    if (arguments_ === undefined) return role === "binder" ? current : undefined;
    if (scope.shape.isTypeReference(type) || role === "binder" && scope.checker.getTypeSymbol(type) === undefined || arguments_.length === 0 ||
      !admit(scope, "edges")) return undefined;
    const written = scope.checker.getSymbolAtLocation(reference.TypeName);
    if (written === undefined) return undefined;
    const alias = scope.checker.getAliasStep(written)?.kind === "symbol" ? scope.checker.getAliasedSymbol(written) : written;
    if (alias === undefined || !admit(scope, "edges")) return undefined;
    const declarations = scope.checker.getSymbolDeclarations(alias);
    const declaration = declarations[0];
    if (declarations.length !== 1 || ast.kindName(declaration) !== "KindTypeAliasDeclaration") return undefined;
    const result = ast.typeNode(declaration);
    const parameterName = result === undefined ? undefined : parameterReferenceName(scope, result);
    if (parameterName === undefined || !admit(scope, "edges")) return undefined;
    const selected = scope.checker.getSymbolAtLocation(parameterName);
    if (selected === undefined) return undefined;
    const parameters = ast.typeParameters(declaration);
    let argument: Node | undefined;
    for (let index = 0; index < parameters.length; ++index) {
      if (!admit(scope, "edges")) return undefined;
      const parameter = parameters[index];
      if (parameter === undefined) return throwInvariant(invariant("A written alias must retain its actual parameter inventory."));
      if (scope.checker.getSymbolAtLocation(ast.name(parameter)) === selected) {
        if (!admit(scope, "edges")) return undefined;
        argument = arguments_[index];
        break;
      }
    }
    if (argument === undefined) return undefined;
    const checked = sourceType(scope, { kind: "annotation", node: current });
    if (checked?.type !== type || checked.causes.length !== 0) return undefined;
    current = argument;
  }
  return undefined;
}

function authoredSelfOwner(scope: CaptureScope, type: Type, syntax: Node): Node | undefined {
  const ast = scope.checked.ast;
  let annotation = syntax;
  let parent = ast.parent(annotation);
  let method: "KindMethodSignature" | "KindMethodDeclaration" | undefined;
  while (parent !== undefined) {
    const kind = ast.kindName(parent);
    if (kind === "KindMethodSignature" || kind === "KindMethodDeclaration") {
      method = kind;
      break;
    }
    if (!admit(scope, "edges")) return undefined;
    if (kind === "KindParameter" ? ast.typeNode(parent) !== annotation : !typeNodeKinds.includes(kind.replace(/^Kind/u, "")))
      return undefined;
    annotation = parent;
    parent = ast.parent(annotation);
  }
  if (parent === undefined || method === undefined
    || ast.typeNode(parent) !== annotation && ast.kindName(annotation) !== "KindParameter") return undefined;
  const owner = ast.parent(parent);
  if (owner === undefined) return undefined;
  const kind = ast.kindName(owner);
  if (method === "KindMethodDeclaration") {
    if (kind !== "KindClassDeclaration" && kind !== "KindClassExpression") return undefined;
    const symbol = scope.checker.getTypeSymbol(type);
    return symbol !== undefined && scope.checker.getSymbolValueDeclaration(symbol) === owner ? owner : undefined;
  }
  if (kind !== "KindInterfaceDeclaration") return undefined;
  const symbol = scope.checker.getSymbolAtLocation(ast.name(owner));
  return symbol !== undefined && scope.checker.getTypeSymbol(type) === symbol ? owner : undefined;
}

function instanceReceiverSelf(scope: CaptureScope, type: Type, syntax: Node): Extract<RawTypeForm, { readonly kind: "self" }> | null {
  if (!admit(scope, "edges")) return null;
  const symbol = scope.checker.getTypeSymbol(type);
  if (symbol === undefined || scope.checker.getSymbolAtLocation(syntax) !== symbol) return null;
  if (!admit(scope, "edges")) return null;
  const classOwner = scope.checker.getSymbolValueDeclaration(symbol);
  const ast = scope.checked.ast;
  const kind = ast.kindName(classOwner);
  if (classOwner === undefined || kind !== "KindClassDeclaration" && kind !== "KindClassExpression") return null;
  if (!admit(scope, "edges")) return null;
  const apparent = scope.shape.getApparentType(type);
  const declared = scope.checker.getDeclaredTypeOfSymbol(symbol);
  if (apparent === undefined || declared === undefined || apparent === type || type === declared
    || scope.shape.getTypeReferenceTarget(apparent) !== declared) return null;
  const owner = referenceTo(scope, scope.program, classOwner);
  if (scope.meter.refusal !== null) return null;
  if (owner === null) return throwInvariant(invariant("A class receiver must retain its actual checked class owner."));
  return { kind: "self", owner };
}

function projectedReceiver(scope: CaptureScope, use: ReceiverProjectionUse, type: Type): ReceiverUse | DeclaredArgumentsUse | null {
  if (use.source.kind === "tuple-array-result")
    return projectedTupleReceiver(scope, use.receiver, use.syntax, use.source.signature, use.source.element, type);
  if (type !== use.receiver.type) return use.source.kind === "result"
    ? projectedDeclaredArgument(scope, use, type, use.source.signature) : null;
  if (scope.checked.ast.kindName(use.syntax) === "KindThisType") {
    if (use.source.kind !== "result" || !admit(scope, "edges")) return null;
    const original = sourceType(scope, { kind: "signature-return", signature: use.source.signature })?.type;
    if (original === undefined || original === type || !admit(scope, "edges")) return null;
    const authored = sourceType(scope, { kind: "annotation", node: use.syntax });
    return authored?.type === original && authored.causes.length === 0 && authoredSelfOwner(scope, original, use.syntax) !== undefined
      && scope.checker.getTypeSymbol(original) === use.receiver.target ? use.receiver : null;
  }
  const original = directReceiverSource(scope, use.receiver, use.syntax);
  if (original === undefined) return null;
  const source = use.source.kind === "formal" ? use.source.type
    : admit(scope, "edges") ? sourceType(scope, { kind: "signature-return", signature: use.source.signature })?.type : undefined;
  return source === original ? use.receiver : null;
}

function projectedTupleReceiver(scope: CaptureScope, receiver: ReceiverUse, syntax: Node, signature: Signature, element: Node,
  type: Type): ReceiverUse | null {
  const slot = onlyReceiverSlot(receiver);
  if (slot?.declaration !== null || !admit(scope, "edges")) return null;
  const original = sourceType(scope, { kind: "signature-return", signature });
  if (original === undefined || original.causes.length !== 0 || !admit(scope, "edges")) return null;
  const written = sourceType(scope, { kind: "annotation", node: syntax });
  if (written?.type !== original.type || written.causes.length !== 0 || !admit(scope, "edges")) return null;
  const input = localTypeArgument(scope, original.type);
  if (input?.argument !== slot.parameter || !admit(scope, "edges")) return null;
  const target = scope.shape.getTypeReferenceTarget(original.type);
  if (target === undefined || scope.shape.getTypeReferenceTarget(type) !== target) return null;
  const output = localTypeArgument(scope, type);
  if (output?.parameter !== input.parameter || output.argument !== slot.argument || !admit(scope, "edges")) return null;
  const name = parameterReferenceName(scope, element);
  const binder = name === undefined ? undefined : scope.checker.getTypeSymbol(slot.parameter);
  if (binder === undefined || scope.checker.getSymbolAtLocation(name) !== binder) return null;
  const selected = sourceType(scope, { kind: "annotation", node: element });
  if (scope.meter.refusal !== null) return null;
  const symbol = scope.checker.getTypeSymbol(target);
  if (selected?.type !== slot.parameter || selected.causes.length !== 0 || symbol === undefined || !admit(scope, "facts")) return null;
  return { kind: "receiver", type, target: symbol, nativeTarget: target, application: syntax, forwardedAlias: null,
    slots: new Map([[output.parameter, { ...slot, parameter: output.parameter }]]) };
}

function projectedDeclaredArgument(scope: CaptureScope, use: ReceiverProjectionUse, type: Type, signature: Signature): DeclaredArgumentsUse | null {
  const syntax = unaryTypeReference(scope, use.syntax);
  if (syntax === undefined || !admit(scope, "edges")) return null;
  const receiver = use.receiver;
  const slot = onlyReceiverSlot(receiver);
  if (slot === undefined) return null;
  const target = scope.shape.getTypeReferenceTarget(type);
  if (target === undefined) return null;
  const symbol = scope.checker.getTypeSymbol(target);
  if (symbol === undefined || symbol === receiver.target || scope.checker.getSymbolAtLocation(syntax.name) !== symbol) return null;
  const binderName = parameterReferenceName(scope, syntax.argument);
  if (binderName !== undefined) {
    const binder = scope.checker.getTypeSymbol(slot.parameter);
    if (binder === undefined || scope.checker.getSymbolAtLocation(binderName) !== binder) return null;
  } else if (tupleSyntax(scope, syntax.argument) === undefined) return null;
  const selected = scope.shape.getTypeReferenceArgumentInfos(type);
  const applied = selected?.[0];
  if (selected?.length !== 1 || applied?.scope !== "local" ||
    (binderName === undefined ? !scope.shape.isTuple(applied.argument) : applied.argument !== slot.argument) || !admit(scope, "edges")) return null;
  const answer = sourceType(scope, { kind: "signature-return", signature });
  if (answer === undefined || answer.causes.length !== 0 || scope.shape.getTypeReferenceTarget(answer.type) !== target || !admit(scope, "edges")) return null;
  const original = answer.type;
  const annotation = sourceType(scope, { kind: "annotation", node: use.syntax });
  if (annotation?.type !== original || annotation.causes.length !== 0) return null;
  const inputs = scope.shape.getTypeReferenceArgumentInfos(original);
  const input = inputs?.[0];
  if (inputs?.length !== 1 || input?.scope !== "local" || input.parameter !== applied.parameter ||
    (binderName === undefined ? !scope.shape.isTuple(input.argument) : input.argument !== slot.parameter) || !admit(scope, "edges")) return null;
  const authored = sourceType(scope, { kind: "annotation", node: syntax.argument });
  if (authored?.type !== input.argument || authored.causes.length !== 0) return null;
  const selectedUse: Node | TupleProjectionUse = binderName === undefined
    ? { kind: "tuple-projection", syntax: syntax.argument, original: input.argument, receiver } : slot.source;
  return { kind: "declared-arguments",
    slots: new Map([[applied.parameter, { authored: syntax.argument, selected: selectedUse, argument: applied.argument }]]) };
}

function authoredTupleArgument(scope: CaptureScope, type: Type, originalUse: OriginalTypeUse,
  argument: Type, ordinal: number): { readonly authored: Node; readonly selected: Node } | null {
  const source = admittedTypeUse(scope, originalUse);
  const ast = scope.checked.ast;
  const kind = ast.kindName(source);
  if (kind !== "KindTypeReference" &&
    (kind !== "KindExpressionWithTypeArguments" || !admit(scope, "edges") || !authoredHeritage(ast, source))) return null;
  const application = writtenApplication(scope, source);
  if (source === undefined || application?.name == null || ordinal >= application.arguments.length
    || !admit(scope, "edges")) return null;
  const target = scope.shape.getTypeReferenceTarget(type);
  const symbol = target === undefined ? undefined : scope.checker.getTypeSymbol(target);
  if (symbol === undefined || scope.checker.getSymbolAtLocation(application.name) !== symbol) return null;
  if ("Kind" in originalUse) {
    if (!admit(scope, "edges")) return null;
    const annotation = sourceType(scope, { kind: "annotation", node: source });
    if (annotation?.type !== type || annotation.causes.length !== 0) return null;
  }
  if (!admit(scope, "edges")) return null;
  const node = application.arguments[ordinal];
  if (node === undefined || tupleSyntax(scope, node) === undefined) return null;
  const authored = sourceType(scope, { kind: "annotation", node });
  return authored?.type === argument && authored.causes.length === 0 ? { authored: node, selected: node } : null;
}

function tupleAnnotationOf(scope: CaptureScope, type: Type, annotation: Node | undefined): Node | undefined {
  return tupleLayoutOf(scope, type, annotation)?.source;
}

function tupleLayoutOf(scope: CaptureScope, type: Type, annotation: Node | undefined): WrittenTuple | undefined {
  if (annotation === undefined || !admit(scope, "edges")) return undefined;
  return resolveTupleLayout(scope, type, annotation);
}

function resolveTupleLayout(scope: CaptureScope, type: Type, annotation: Node): WrittenTuple | undefined {
  const ast = scope.checked.ast;
  const checked = sourceType(scope, { kind: "annotation", node: annotation });
  if (checked?.type !== type || checked.causes.length !== 0) return undefined;
  const direct = tupleSyntax(scope, annotation);
  if (direct !== undefined) return direct;
  const name = ast.kindName(annotation) === "KindTypeReference" ? ast.as.AsTypeReferenceNode(annotation)?.TypeName : undefined;
  const alias = type.alias?.symbol;
  if (name === undefined || alias === undefined || !admit(scope, "edges")) return undefined;
  const selected = scope.checker.getSymbolAtLocation(name);
  if (selected === undefined) return undefined;
  if (selected !== alias) {
    if (!admit(scope, "edges")) return undefined;
    const target = scope.checker.getAliasStep(selected);
    if (target?.kind !== "symbol" || target.symbol !== alias) return undefined;
  }
  let declaration: Node | undefined;
  for (const candidate of scope.checker.getSymbolDeclarations(alias)) {
    if (!admit(scope, "edges")) return undefined;
    if (candidate === undefined || ast.kindName(candidate) !== "KindTypeAliasDeclaration") continue;
    if (declaration !== undefined) return undefined;
    declaration = candidate;
  }
  if (declaration === undefined) return undefined;
  const result = ast.typeNode(declaration);
  const layout = result === undefined ? undefined : tupleSyntax(scope, result);
  if (layout === undefined || !admit(scope, "edges")) return undefined;
  const definition = sourceType(scope, { kind: "annotation", node: result });
  if (definition === undefined || definition.causes.length !== 0) return undefined;
  if (ast.typeParameters(declaration).length === 0) return definition.type === type ? layout : undefined;
  if (!admit(scope, "edges")) return undefined;
  const target = scope.shape.getTypeReferenceTarget(type);
  if (target === undefined || scope.shape.getTypeReferenceTarget(definition.type) !== target || !admit(scope, "facts")) return undefined;
  return { ...layout, source: annotation, aliasDeclaration: declaration };
}

function aliasSlotAnnotation(scope: CaptureScope, layout: AliasSlotLayout | undefined, operand: Node | undefined): Node | undefined {
  if (layout?.aliasDeclaration === undefined || operand === undefined) return operand;
  const ast = scope.checked.ast;
  const parameters = ast.typeParameters(layout.aliasDeclaration);
  let bound = parameters.length;
  while (operand !== undefined) {
    const name = parameterReferenceName(scope, operand);
    if (name === undefined) return operand;
    if (!admit(scope, "edges")) return undefined;
    const symbol = scope.checker.getSymbolAtLocation(name);
    if (symbol === undefined) return operand;
    if (!admit(scope, "edges")) return undefined;
    const formal = scope.checker.getSymbolDeclarations(symbol)[0];
    if (formal === undefined || ast.kindName(formal) !== "KindTypeParameter" || ast.parent(formal) !== layout.aliasDeclaration) return operand;
    let index = 0;
    for (; index < bound; index++) {
      if (!admit(scope, "edges")) return undefined;
      if (parameters[index] === formal) break;
    }
    if (index === bound) return throwInvariant(invariant("An alias default can refer only to an earlier parameter."));
    if (!admit(scope, "edges")) return undefined;
    const arguments_ = ast.as.AsTypeReferenceNode(layout.source)?.TypeArguments?.Nodes;
    if (arguments_ !== undefined && index < arguments_.length) {
      const argument = arguments_[index];
      if (argument === undefined) return throwInvariant(invariant("An alias requires its actual written type argument."));
      return argument;
    }
    operand = ast.as.AsTypeParameterDeclaration(formal)?.DefaultType;
    bound = index;
  }
  return throwInvariant(invariant("An omitted alias argument requires its checked default."));
}

function inferredTupleBindingRoot(scope: CaptureScope, occurrence: Node | undefined): "initializer" | "nested" | null {
  const ast = scope.checked.ast;
  let operand = occurrence;
  let declaration = ast.kindName(occurrence) === "KindVariableDeclaration" ? occurrence : ast.parent(occurrence);
  let path: number[] | null = null;
  while (declaration !== undefined) {
    if (isTupleContextWrapper(scope, declaration)) {
      if (tupleContextOperand(scope, declaration) !== operand) return null;
    } else if (ast.kindName(declaration) === "KindArrayLiteralExpression") {
      if (!admit(scope, "edges")) return null;
      const slots = ast.as.AsArrayLiteralExpression(declaration)?.Elements?.Nodes;
      if (slots === undefined) return null;
      let position = 0;
      for (; position < slots.length; position += 1) {
        if (!admit(scope, "edges")) return null;
        if (slots[position] === operand) break;
      }
      if (position === slots.length || !admit(scope, "facts", path === null ? 2 : 1)) return null;
      (path ??= []).push(position);
    } else break;
    operand = declaration;
    declaration = ast.parent(declaration);
  }
  const variable = ast.kindName(declaration) === "KindVariableDeclaration" ? ast.as.AsVariableDeclaration(declaration) : undefined;
  if (variable === undefined || variable.Type !== undefined || variable.Initializer === undefined
    || declaration !== occurrence && variable.Initializer !== operand) return null;
  let pattern = variable.name;
  for (let depth = (path?.length ?? 0) - 1; depth >= 0; depth -= 1) {
    if (ast.kindName(pattern) !== "KindArrayBindingPattern" || !admit(scope, "edges")) return null;
    const ordinal = path?.[depth];
    const element = ordinal === undefined ? undefined : ast.as.AsBindingPattern(pattern)?.Elements?.Nodes[ordinal];
    const binding = ast.as.AsBindingElement(element);
    if (binding === undefined || ast.parent(element) !== pattern
      || binding.PropertyName !== undefined || binding.Initializer !== undefined || binding.DotDotDotToken !== undefined) return null;
    pattern = binding.name;
  }
  return ast.kindName(pattern) === "KindArrayBindingPattern" ? path === null ? "initializer" : "nested" : null;
}

function indexedTupleBindingSource(scope: CaptureScope, declaration: Node): Type | null {
  if (!admit(scope, "edges", 3)) return null;
  const { ast } = scope.checked;
  const variable = ast.as.AsVariableDeclaration(declaration);
  if (variable === undefined || variable.Type !== undefined || variable.Initializer !== undefined) return null;
  if (!admit(scope, "edges", 3)) return null;
  const list = ast.parent(declaration);
  const statement = list === undefined ? undefined : ast.parent(list);
  const loop = ast.as.AsForInOrOfStatement(statement);
  if (statement === undefined || ast.kindName(statement) !== "KindForOfStatement" || loop === undefined
    || loop.Initializer !== list || loop.AwaitModifier !== undefined || loop.Expression === undefined) return null;
  const listId = list === undefined ? undefined : scope.ownNodes.get(list);
  const declarationId = scope.ownNodes.get(declaration);
  const original = listId === undefined ? undefined : scope.syntaxOf(listId);
  if (declarationId === undefined || original?.kind !== "VariableDeclarationList" || original.declarations.nodes.length !== 1
    || original.declarations.nodes[0]?.id !== declarationId) return null;
  if (!admit(scope, "edges")) return null;
  const retained = scope.tables.iterations?.get(statement);
  const selected = retained ?? readLoopSelection(scope, statement, loop.Expression, "for-of");
  if (selected === null || !admit(scope, "edges", 3)) return null;
  const type = selected.sourceElementType;
  const mechanism = selected.mechanism;
  if (mechanism.kind !== "array-like-index" || mechanism.selectedIndexType !== type || !scope.shape.isTuple(type)) return null;
  if (retained === undefined) {
    if (!admit(scope, "facts", scope.tables.iterations === null ? 2 : 1)) return null;
    (scope.tables.iterations ??= new Map()).set(statement, selected);
  }
  return type;
}

function actualIndexedTupleBinding(scope: CaptureScope, occurrence: Node | undefined, type: Type): boolean {
  if (occurrence === undefined || !admit(scope, "edges")) return false;
  const { ast } = scope.checked;
  let declaration = occurrence;
  if (ast.kindName(occurrence) === "KindIdentifier") {
    const symbol = scope.checker.getSymbolAtLocation(occurrence);
    const selected = symbol === undefined ? undefined : scope.checker.getSymbolValueDeclaration(symbol);
    if (selected === undefined) return false;
    declaration = selected;
  }
  return indexedTupleBindingSource(scope, declaration) === type;
}

function inheritedTupleSource(scope: CaptureScope, component: RawComponent, type: Type): Node | undefined {
  const path = component.path;
  if (path === null) return undefined;
  const arraySlot = path.step.kind === "argument-place" && path.step.index === 0 && path.prefix !== null;
  const result = arraySlot && path.prefix !== null ? scope.tables.components[path.prefix]?.path : path;
  if (result?.step.kind !== "result" || result.prefix !== null) return undefined;
  const signature = scope.tables.signatures[result.step.signature];
  if (signature?.target == null || signature.declaration === null || signature.owner === null ||
    !sameSource(signature.owner, component.root)) return undefined;
  const ast = scope.checked.ast;
  const anchor = admittedTypeUse(scope, signature.owner);
  const method = admittedTypeUse(scope, signature.declaration);
  if (ast.kindName(anchor) !== "KindInterfaceDeclaration" || ast.kindName(method) !== "KindMethodSignature" ||
    !admit(scope, "edges")) return undefined;
  const declaring = ast.parent(method);
  const written = ast.typeNode(method);
  if (declaring === anchor || written === undefined || ast.kindName(declaring) !== "KindInterfaceDeclaration") return undefined;
  let operand = unparenthesizedType(scope, written);
  if (operand === undefined) return undefined;
  if (arraySlot) {
    const form = signature.result.kind === "available" ? scope.tables.types[signature.result.value]?.form : undefined;
    if (form?.kind !== "available" || (form.value.kind !== "declared" && form.value.kind !== "merged-interface-dependency") ||
      form.value.nativeArrayReadonly === null || !admit(scope, "edges")) return undefined;
    const expected = sourceType(scope, { kind: "annotation", node: written });
    const array = expected === undefined || expected.causes.length !== 0 ? null : readInterfaceApplication(scope, expected.type);
    if (array == null || array.nativeArrayReadonly !== form.value.nativeArrayReadonly) return undefined;
    operand = unaryTypeReference(scope, operand)?.argument ?? writtenBracketedElement(scope, operand);
  }
  const name = operand === undefined ? undefined : parameterReferenceName(scope, operand);
  if (name === undefined || !admit(scope, "edges")) return undefined;
  const binder = scope.checker.getSymbolAtLocation(name);
  const target = scope.checker.getSymbolAtLocation(ast.name(declaring));
  const receiver = scope.checker.getSymbolAtLocation(ast.name(anchor));
  if (binder === undefined || target === undefined || receiver === undefined || receiver === target || !admit(scope, "edges")) return undefined;
  const neutral = scope.checker.getDeclaredTypeOfSymbol(receiver);
  if (neutral === undefined || !scope.tables.interfaceDescriptions.has(neutral)) return undefined;
  const fragments = nativeInterfaceDeclarations(scope, neutral);
  if (fragments == null) return undefined;
  let selected: Node | undefined;
  for (let fragment = 0; fragment < fragments.length; fragment += 1) {
    if (!admit(scope, "edges")) return undefined;
    const clauses = ast.as.AsInterfaceDeclaration(fragments[fragment])?.HeritageClauses?.Nodes;
    for (let clause = 0; clauses !== undefined && clause < clauses.length; clause += 1) {
      if (!admit(scope, "edges")) return undefined;
      const bases = ast.as.AsHeritageClause(clauses[clause])?.Types?.Nodes;
      for (let index = 0; bases !== undefined && index < bases.length; index += 1) {
        if (!admit(scope, "edges")) return undefined;
        const base = bases[index];
        const application = ast.as.AsExpressionWithTypeArguments(base);
        if (application?.Expression === undefined || !bindsWrittenTypeTarget(scope, application.Expression, target)) {
          if (scope.meter.refusal !== null) return undefined;
          continue;
        }
        const checked = sourceType(scope, { kind: "annotation", node: base });
        if (checked === undefined || checked.causes.length !== 0) return undefined;
        const bound = readInterfaceApplication(scope, checked.type);
        if (bound == null || scope.checker.getTypeSymbol(bound.target) !== target) return undefined;
        let ordinal = 0;
        for (let slot = 0; slot < bound.arguments.length; slot += 1) {
          if (!admit(scope, "edges")) return undefined;
          const entry = bound.arguments[slot];
          if (entry?.scope !== "local") continue;
          const position = ordinal++;
          if (scope.checker.getTypeSymbol(entry.parameter) !== binder || entry.argument !== type) continue;
          const input = application.TypeArguments?.Nodes[position];
          if (input === undefined || selected !== undefined) return undefined;
          selected = input;
        }
      }
    }
  }
  return selected;
}

function captureTuple(scope: CaptureScope, type: Type, position: RawComponentId,
  originalUse: OriginalTypeUse | null, binding: TupleProjectionUse | ContextualTupleUse | LiteralTupleUse | BindingPatternTuple | null,
  projection: ProjectedOperandUse | null, contextual: boolean): RawTypeForm | null {
  const parent = scope.tables.components[position];
  if (parent === undefined) return throwInvariant(invariant("A tuple type requires its actual captured component."));
  const nativeProjection = projection?.role === "indexed-tuple-object" || projection?.role === "declared-tuple-argument"
    || projection?.role === "receiver-tuple-result" || projection?.role === "applied-tuple-result" || projection?.role === "binding-tuple-slot"
    || projection?.role === "selected-method-tuple" || projection?.role === "selected-method-direct-tuple" || projection?.role === "iteration-element"
    || projection?.role === "interface-call-binding"
    || projection?.role === "tuple-element" || projection?.role === "spread-tuple-element"
    || projection?.role === "spread-element-view" || projection?.role === "spread-union-member" || projection?.role === "rest-union-member";
  const prefix = parent.path?.prefix;
  if (nativeProjection && (projection.type !== type || originalUse !== null || binding !== null
    || (projection.role === "receiver-tuple-result" ? parent.path?.step.kind !== "result" || prefix !== null
      : projection.role === "applied-tuple-result" ? parent.path !== null && (prefix !== null
        || parent.path.step.kind !== "result" && parent.path.step.kind !== "argument-place")
      : projection.role === "binding-tuple-slot" ? parent.path !== null
      : projection.role === "selected-method-direct-tuple" ? parent.path === null
        ? !sameSource(parent.root, projection.invocation)
        : prefix !== null || parent.path.step.kind !== "result"
          || !sameSource(parent.root, projection.invocation) && !sameSource(parent.root, projection.callee)
      : projection.role === "interface-call-binding" ? !sameSource(parent.root, projection.invocation) || prefix !== null
        || parent.path?.step.kind !== "type-argument" || parent.path.step.index !== projection.ordinal
        || !sameSource(parent.path.step.declaration, projection.parameter)
      : projection.role === "selected-method-tuple" ? parent.path?.step.kind === "parameter" ? prefix !== null
        : parent.path?.step.kind !== "argument-place" || parent.path.step.index !== 0
      : projection.role === "indexed-tuple-object" ? parent.path?.step.kind !== "projection-source"
      : projection.role === "iteration-element" ? parent.root !== projection.occurrence
        || prefix !== null || parent.path?.step.kind !== "element"
      : projection.role === "tuple-element" || projection.role === "spread-union-member" || projection.role === "rest-union-member" ? parent.root !== projection.parent.root
        || prefix !== (projection.parent.path === null ? null : projection.parent.id)
        || parent.path?.step.kind !== (projection.role === "tuple-element" ? "tuple-element" : "union-member")
        || parent.path.step.index !== projection.ordinal
        || projection.role === "rest-union-member" && projection.parent.path?.step.kind !== "parameter"
      : projection.role === "spread-tuple-element" ? parent.root !== projection.invocation
        || prefix !== null || parent.path?.step.kind !== "argument-place" || parent.path.step.index !== projection.ordinal
      : projection.role === "spread-element-view" ? parent.root !== projection.occurrence || parent.path !== null || !projection.tuples.has(type)
      : parent.path?.step.kind !== "argument-place" || prefix === null || prefix === undefined ||
        scope.tables.components[prefix]?.path?.step.kind !== "result")))
    return throwInvariant(invariant("A projected source must retain its exact native tuple and component."));
  const ast = scope.checked.ast;
  let patternSlots: readonly (Node | undefined)[] | undefined;
  if (binding?.kind === "binding-pattern-tuple") {
    if (!admit(scope, "edges")) return null;
    const role = parent.path?.step.kind;
    patternSlots = ast.as.AsBindingPattern(binding.pattern)?.Elements?.Nodes;
    if (binding.original !== type || originalUse !== null || (role !== "source-member" && role !== "tuple-element")
      || ast.kindName(binding.pattern) !== "KindArrayBindingPattern" || patternSlots === undefined)
      return throwInvariant(invariant("An inferred tuple requires its actual selected binding pattern and component."));
  }
  let literalSlots: readonly (Node | undefined)[] | undefined;
  if (binding?.kind === "literal-tuple") {
    if (!admit(scope, "edges")) return null;
    literalSlots = ast.as.AsArrayLiteralExpression(binding.expression)?.Elements?.Nodes;
    if (originalUse !== null) {
      const annotation = admittedTypeUse(scope, originalUse);
      if (scope.meter.refusal !== null || !admit(scope, "edges")) return null;
      const assertion = ast.parent(annotation);
      if (annotation === undefined || assertion === undefined || !ast.isConstAssertion(assertion))
        return throwInvariant(invariant("A tuple annotation may retain literal evidence only from its actual const assertion."));
      const view = writtenAssertion(scope, assertion);
      if (scope.meter.refusal !== null || !admit(scope, "edges")) return null;
      if (view?.Type !== annotation || scope.tables.tupleLiteralReads?.get(assertion) !== binding)
        return throwInvariant(invariant("A const tuple annotation must retain its actual checked operand proof."));
    }
    if (literalSlots === undefined)
      return throwInvariant(invariant("An executing tuple literal requires its actual checked expression and native result."));
  }
  let source = binding?.kind === "literal-tuple" || binding?.kind === "binding-pattern-tuple" ? undefined
    : binding?.syntax ?? (originalUse === null ? undefined : admittedTypeUse(scope, originalUse));
  let syntax = source === undefined ? undefined : tupleSyntax(scope, source);
  if (scope.meter.refusal !== null) return null;
  if (!nativeProjection && syntax === undefined && (binding === null || binding.kind === "contextual-tuple")) {
    if (source === undefined && parent.path === null) {
      const occurrence = admittedTypeUse(scope, parent.root);
      if (occurrence !== undefined && scope.checked.ast.kindName(occurrence) === "KindVariableDeclaration")
        source = scope.checked.ast.typeNode(occurrence);
    }
    if (source === undefined && originalUse === null) source = inheritedTupleSource(scope, parent, type);
    if (scope.meter.refusal !== null) return null;
    syntax = tupleLayoutOf(scope, type, source);
    if (scope.meter.refusal !== null) return null;
  }
  const inferredPattern = !nativeProjection && syntax === undefined && literalSlots === undefined && patternSlots === undefined;
  let requireLabels = false;
  if (inferredPattern) {
    const occurrence = originalUse === null && binding === null && parent.path === null
      ? admittedTypeUse(scope, parent.root) : undefined;
    if (scope.meter.refusal !== null) return null;
    const qualified = inferredTupleBindingRoot(scope, occurrence);
    if (scope.meter.refusal !== null) return null;
    if (qualified === null && !actualIndexedTupleBinding(scope, occurrence, type)) {
      if (scope.meter.refusal !== null) return null;
      requireLabels = true;
    }
    if (qualified === "nested" && !contextual) {
      const literal = occurrence === undefined ? undefined : tupleLiteralExpression(scope, occurrence);
      if (scope.meter.refusal !== null || !admit(scope, "edges")) return null;
      literalSlots = ast.as.AsArrayLiteralExpression(literal)?.Elements?.Nodes;
      if (literalSlots === undefined)
        throw new TypeError("front: a nested inferred tuple value requires its actual literal operands");
    }
  }
  const original = binding?.original ?? type;
  if (!admit(scope, "edges")) return null;
  const target = scope.shape.getTypeReferenceTarget(original);
  if (target === undefined || scope.shape.getTypeReferenceTarget(type) !== target)
    throw new TypeError("front: a tuple requires its actual unchanged native slot inventory");
  const originalTuple = scope.shape.getTupleInfo(original);
  if (original !== type && !admit(scope, "edges")) return null;
  const selectedTuple = original === type ? originalTuple : scope.shape.getTupleInfo(type);
  if (originalTuple === undefined || selectedTuple === undefined || selectedTuple.readonly !== originalTuple.readonly)
    throw new TypeError("front: a tuple requires its actual native target and ordered slot information");
  const { elements: originalSlots } = originalTuple;
  const { elements: selected } = selectedTuple;
  if (requireLabels && selected.length === 0)
    throw new TypeError("front: a tuple requires its actual authored, projected or inferred destructuring association");
  if (originalSlots.length !== selected.length || literalSlots !== undefined && literalSlots.length !== selected.length
    || patternSlots !== undefined && patternSlots.length !== selected.length || syntax !== undefined &&
    (originalSlots.length !== syntax.elements.length || syntax.readonly !== originalTuple.readonly))
    throw new TypeError("front: a tuple requires its actual unflattened authored slots");
  const projectedTuple = binding?.kind === "tuple-projection" && onlyReceiverSlot(binding.receiver)?.declaration === null;
  const elements: RawParameter[] = [];
  for (let index = 0; index < selected.length; index += 1) {
    if (!admit(scope, "edges")) return null;
    const before = originalSlots[index];
    const slot = selected[index];
    const annotation = syntax?.elements[index];
    const label = before?.declaration;
    if (requireLabels && label === undefined)
      throw new TypeError("front: a tuple requires its actual authored, projected or inferred destructuring association");
    const role = ast.kindName(annotation);
    if (before === undefined || slot === undefined || literalSlots !== undefined && slot.type !== before.type ||
      before.elementKind === "rest" || slot.elementKind !== before.elementKind ||
      slot.declaration !== label || label !== undefined && syntax !== undefined && label !== annotation ||
      label === undefined && (slot.elementKind === "variadic" ? role !== "KindRestType"
        : syntax !== undefined && (annotation === undefined || role === "KindRestType" ||
          (role === "KindOptionalType") !== (slot.elementKind === "optional"))))
      throw new TypeError("front: a tuple slot requires its actual ordered unlabelled association");
    let operand = slot.elementKind === "variadic" ? ast.as.AsRestTypeNode(annotation)?.Type : annotation;
    if (label !== undefined) {
      if (!admit(scope, "edges")) return null;
      const declaration = ast.as.AsNamedTupleMember(label) ?? ast.as.AsParameterDeclaration(label);
      if (declaration?.Type === undefined || ast.parent(declaration.Type) !== label ||
        (declaration.DotDotDotToken !== undefined) !== (slot.elementKind === "variadic"))
        throw new TypeError("front: a labelled tuple requires the actual selected slot's type syntax");
      operand = declaration.Type;
    } else if (role === "KindOptionalType") {
      if (!admit(scope, "edges")) return null;
      operand = ast.as.AsOptionalTypeNode(annotation)?.Type;
      if (operand === undefined || ast.parent(operand) !== annotation)
        throw new TypeError("front: an optional tuple slot requires its own present annotation");
    }
    if (slot.elementKind === "variadic" && operand === undefined)
      throw new TypeError("front: a generic tuple spread requires its actual authored sequence operand");
    let nestedUse: LiteralTupleUse | ProjectedOperandUse | BindingPatternTuple | UnionArmUse | AuthoredFormalArms | null = null;
    operand = aliasSlotAnnotation(scope, syntax, operand);
    if (scope.meter.refusal !== null) return null;
    if (operand !== undefined) {
      const authored = sourceType(scope, { kind: "annotation", node: operand });
      if (scope.meter.refusal !== null) return null;
      if (authored === undefined || authored.causes.length !== 0)
        throw new TypeError("front: a tuple slot requires its actual authored checker type");
      if (authored.type !== before.type) {
        if (slot.elementKind !== "optional" || slot.type !== before.type || (label === undefined && annotation === undefined))
          throw new TypeError("front: a tuple slot requires its actual authored checker type");
        const atSlot = label !== undefined ? sourceType(scope, { kind: "expression", node: label })
          : sourceType(scope, { kind: "annotation", node: annotation });
        if (scope.meter.refusal !== null) return null;
        if (atSlot?.type !== before.type || atSlot.causes.length !== 0)
          throw new TypeError("front: an optional tuple slot requires its own checked type");
        nestedUse = optionalAnnotationArm(scope, before.type, operand, authored.type);
        if (scope.meter.refusal !== null) return null;
        if (nestedUse === null) {
          nestedUse = authoredCompoundArms(scope, before.type, operand, "optional", () => scope.shape.getUnionOrIntersectionTypes(before.type));
          if (scope.meter.refusal !== null) return null;
          if (nestedUse === null && !scope.shape.isBooleanLike(authored.type))
            throw new TypeError("front: an optional labelled tuple slot requires its selected present type");
        }
        operand = undefined;
      }
    }
    let sourceUse: Node | null = operand ?? null;
    if (patternSlots !== undefined) {
      if (!admit(scope, "edges")) return null;
      const element = patternSlots[index];
      const bound = ast.as.AsBindingElement(element);
      if (element === undefined || binding?.kind !== "binding-pattern-tuple" || ast.parent(element) !== binding.pattern
        || slot.elementKind !== "required" || ast.kindName(element) !== "KindOmittedExpression" &&
        (bound === undefined || bound.PropertyName !== undefined || bound.DotDotDotToken !== undefined || bound.Initializer !== undefined))
        return throwInvariant(invariant("An inferred tuple must retain its original ordered fixed binding slots."));
      if (scope.shape.isTuple(slot.type)) {
        if (bound?.name === undefined || ast.kindName(bound.name) !== "KindArrayBindingPattern")
          return throwInvariant(invariant("An inferred tuple slot must retain its nested binding name."));
        if (!admit(scope, "facts")) return null;
        nestedUse = { kind: "binding-pattern-tuple", original: slot.type, pattern: bound.name };
      }
    }
    if (literalSlots !== undefined) {
      const element = literalSlots[index];
      const elementKind = ast.kindName(element);
      if (element === undefined || slot.elementKind !== "required" ||
        elementKind === "KindSpreadElement" || elementKind === "KindOmittedExpression")
        throw new TypeError("front: a finite tuple literal requires the actual written value at each required slot");
      const checked = sourceType(scope, { kind: "expression", node: element });
      if (scope.meter.refusal !== null) return null;
      if (checked === undefined || checked.causes.length !== 0)
        throw new TypeError("front: a tuple literal slot must retain its actual checked value type");
      if (checked.type !== slot.type) {
        if (!admit(scope, "edges")) return null;
        if (scope.shape.getBaseTypeOfLiteralType(checked.type) !== slot.type)
          throw new TypeError("front: a tuple literal slot must retain its actual checked value type or exact native literal base");
      }
      if (!scope.shape.isTuple(slot.type)) sourceUse = element;
      else {
        const nested = unparenthesizedTupleValue(scope, element);
        if (scope.meter.refusal !== null) return null;
        const selected = nested !== undefined && ast.kindName(nested) === "KindArrayLiteralExpression"
          ? retainTupleLiteral(scope, element, nested, slot.type) : valueTupleRead(scope, nested, checked);
        if (scope.meter.refusal !== null) return null;
        if (selected === null)
          throw new TypeError("front: a nested tuple literal value requires its actual checked tuple association");
        if ("Kind" in selected) sourceUse = selected;
        else if (selected.kind === "literal-tuple") nestedUse = selected;
        else {
          if (!admit(scope, "facts")) return null;
          nestedUse = { kind: "projected-operand", role: "tuple-element", type: slot.type, parent, ordinal: index };
        }
      }
    }
    if (binding?.kind === "contextual-tuple" && slot.type !== before.type)
      throw new TypeError("front: a contextual tuple requires its actual unchanged annotation slot types");
    if (binding?.kind === "tuple-projection") {
      const receiver = binding.receiver;
      const bound = receiver.slots.get(before.type);
      if (bound !== undefined && (!projectedTuple || slot.type !== before.type)) {
        if (!admit(scope, "edges")) return null;
        const name = annotation === undefined ? undefined : parameterReferenceName(scope, annotation);
        const symbol = scope.checker.getTypeSymbol(bound.parameter);
        if (name === undefined || symbol === undefined || scope.checker.getSymbolAtLocation(name) !== symbol || slot.type !== bound.argument)
          throw new TypeError("front: a projected tuple slot requires its actual authored binder");
        sourceUse = bound.source;
      } else if (slot.type !== before.type || !projectedTuple && scope.shape.couldContainTypeVariables(before.type))
        throw new TypeError("front: a projected tuple slot requires its actual selected type association");
    }
    const qualified = slot.elementKind !== "variadic" || sourceUse === null ? sourceUse : referenceTo(scope, scope.program, sourceUse);
    if (scope.meter.refusal !== null) return null;
    if (slot.elementKind === "variadic" && qualified === null)
      return throwInvariant(invariant("A variadic slot must retain its actual numbered operand."));
    const componentId = appendComponent(scope, parent, { kind: "tuple-element", index });
    if (componentId === null) return null;
    if (nestedUse === null && qualified === null && (nativeProjection || inferredPattern) && scope.shape.isTuple(slot.type)) {
      if (!admit(scope, "facts")) return null;
      nestedUse = { kind: "projected-operand", role: "tuple-element", type: slot.type, parent, ordinal: index };
    }
    const captured = rawType(scope, () => withoutTypeCause(slot.type), componentId, qualified, nestedUse);
    if (captured === null) return null;
    elements.push({ declaration: null, symbol: null, kind: slot.elementKind, component: componentId, type: captured,
      acceptsOmission: slot.elementKind === "optional", initializer: null, passing: notProvided() });
  }
  return { kind: "tuple", readonly: selectedTuple.readonly, elements };
}

function undefinedUnionArms(scope: CaptureScope, type: Type, reference?: Type):
  { readonly value: Type; readonly valueIndex: number; readonly absent: Type } | undefined {
  if (!scope.shape.isUnion(type)) return undefined;
  const arms = scope.shape.getUnionOrIntersectionTypes(type);
  if (arms.length !== (reference === undefined ? 2 : 3)) return undefined;
  let value: Type | undefined;
  let valueIndex = -1;
  let absent: Type | undefined;
  let matchedReference = reference === undefined;
  for (let index = 0; index < arms.length; index += 1) {
    if (!admit(scope, "edges")) return undefined;
    const arm = arms[index];
    if (arm === undefined) return undefined;
    if (scope.shape.isNullish(arm)) {
      const flags = scope.shape.intrinsicNullishFlags(arm);
      if (!flags.undefined || flags.null || absent !== undefined) return undefined;
      absent = arm;
    } else if (arm === reference) {
      if (matchedReference) return undefined;
      matchedReference = true;
    } else {
      if (value !== undefined) return undefined;
      value = arm;
      valueIndex = index;
    }
  }
  return value === undefined || absent === undefined || !matchedReference ? undefined : { value, valueIndex, absent };
}

function optionalAnnotationArm(scope: CaptureScope, type: Type, syntax: Node, present: Type): UnionArmUse | null {
  if (!admit(scope, "edges") || undefinedUnionArms(scope, type)?.value !== present || !admit(scope, "facts")) return null;
  return { kind: "union-arm", type: present, source: syntax };
}

interface AppliedChoice extends AliasSlotLayout {
  readonly application: RetainedTypeAliasApplication;
}

function choiceArgument(scope: CaptureScope, layout: AppliedChoice, parameter: Type): Type | undefined {
  const bindings = layout.application.bindings;
  for (let index = 0; index < bindings.length; index++) {
    if (!admit(scope, "edges")) return undefined;
    const binding = bindings[index];
    if (binding?.parameter === parameter) return binding.argument;
  }
  return undefined;
}

function appliedChoiceArm(scope: CaptureScope, written: Node, original: Type, layout: AppliedChoice,
  candidates: Set<Type>, sources: Map<Type, Node | DeclaredArgumentsUse>): boolean {
  const bare = unparenthesizedType(scope, written);
  if (bare === undefined) return false;
  const input = localTypeArgument(scope, original);
  if (scope.meter.refusal !== null) return false;
  const element = input === undefined ? bare : writtenBracketedElement(scope, bare) ?? unaryTypeReference(scope, bare)?.argument;
  if (element === undefined || !admit(scope, "edges")) return false;
  const parameter = input?.argument ?? original;
  const argument = choiceArgument(scope, layout, parameter);
  if (argument === undefined) return false;
  const selected = aliasSlotAnnotation(scope, layout, element);
  if (selected === undefined || selected === element) return false;
  const operand = sourceType(scope, { kind: "annotation", node: selected });
  if (operand?.type !== argument || operand.causes.length !== 0) return false;
  if (input === undefined) {
    if (!candidates.delete(operand.type)) return false;
    sources.set(operand.type, selected);
    return true;
  }
  const formal = sourceType(scope, { kind: "annotation", node: element });
  if (formal?.type !== parameter || formal.causes.length !== 0 || !admit(scope, "edges")) return false;
  const target = scope.shape.getTypeReferenceTarget(original);
  if (target === undefined) return false;
  let matched: Type | undefined;
  for (const candidate of candidates) {
    if (!admit(scope, "edges")) return false;
    if (scope.shape.getTypeReferenceTarget(candidate) !== target) continue;
    const output = localTypeArgument(scope, candidate);
    if (scope.meter.refusal !== null) return false;
    if (output?.parameter !== input.parameter || output.argument !== operand.type) continue;
    if (matched !== undefined) return false;
    matched = candidate;
  }
  if (matched === undefined || !admit(scope, "facts", 4)) return false;
  const slots = new Map<Type, DeclaredArgumentUse>();
  slots.set(input.parameter, { authored: selected, selected, argument: operand.type });
  candidates.delete(matched);
  sources.set(matched, { kind: "declared-arguments", slots });
  return true;
}

function authoredCompoundArms(scope: CaptureScope, type: Type, syntax: Node, role: "direct" | "optional" | "rest",
  readNative: () => readonly (Type | undefined)[]): AuthoredFormalArms | null {
  const { ast } = scope.checked;
  const kind = ast.kindName(syntax);
  const union = kind === "KindUnionType" || kind === "KindTypeReference" && role === "direct";
  if (union ? !scope.shape.isUnion(type) : kind !== "KindIntersectionType" || role !== "direct" || !scope.shape.isIntersection(type))
    return null;
  const expected = union ? "KindUnionType" : "KindIntersectionType";
  const native = readNative();
  const unassigned = new Set<Type>();
  for (let index = 0; index < native.length; index += 1) {
    if (!admit(scope, "edges")) return null;
    const arm = native[index];
    if (arm === undefined || unassigned.has(arm) || scope.shape.isError(arm)) return null;
    unassigned.add(arm);
  }
  const sources = new Map<Type, Node | DeclaredArgumentsUse>();
  let current: Type = type;
  let source: Node = syntax;
  let pending: { readonly owner: Type; readonly source: Node }[] | undefined;
  for (;;) {
    let layout: AppliedChoice | null = null;
    let body: Node | undefined = source;
    if (union && ast.kindName(source) === "KindTypeReference") {
      if (current.alias !== undefined && (current.alias.typeArguments.length !== 0 || current.alias.defaultTypeArguments !== undefined)) {
        const application = nativeAliasApplication(scope, current, scope.shape.acquireTypeAliasApplication);
        if (application?.result !== current || !admit(scope, "edges")) return null;
        const name = ast.as.AsTypeReferenceNode(source)?.TypeName;
        if (name === undefined || !bindsWrittenTypeTarget(scope, name, current.alias.symbol)) return null;
        const use = sourceType(scope, { kind: "annotation", node: source });
        if (use?.type !== current || use.causes.length !== 0 || !admit(scope, "facts")) return null;
        layout = { source, aliasDeclaration: application.declaration, application };
        body = unparenthesizedType(scope, application.typeNode);
      } else {
        body = selectedAliasAnnotation(scope, source, current, target => ast.kindName(target) === expected ? target : undefined);
      }
    }
    if (body === undefined || ast.kindName(body) !== expected || !admit(scope, "edges")) return null;
    const written = (union ? ast.as.AsUnionTypeNode(body) : ast.as.AsIntersectionTypeNode(body))?.Types?.Nodes;
    if (written === undefined || written.length < 2 || written.length > unassigned.size) return null;
    for (let index = 0; index < written.length; index += 1) {
      if (!admit(scope, "edges")) return null;
      const arm = written[index];
      if (arm === undefined || role === "rest" && tupleSyntax(scope, arm) === undefined) return null;
      const answer = sourceType(scope, { kind: "annotation", node: arm });
      if (answer === undefined || answer.causes.length !== 0) return null;
      if (unassigned.delete(answer.type)) {
        sources.set(answer.type, arm);
      } else if (union && role !== "rest" && scope.shape.isUnion(answer.type)) {
        if (scope.shape.isBooleanLike(answer.type)) {
          const values = scope.shape.getUnionOrIntersectionTypes(answer.type);
          for (let ordinal = 0; ordinal < values.length; ordinal++) {
            if (!admit(scope, "edges")) return null;
            const value = values[ordinal];
            if (value === undefined || !unassigned.delete(value)) return null;
          }
        } else {
          const nested = unparenthesizedType(scope, arm);
          if (nested === undefined || !admit(scope, "facts", pending === undefined ? 2 : 1)) return null;
          (pending ??= []).push({ owner: answer.type, source: nested });
        }
      } else {
        if (layout === null || !appliedChoiceArm(scope, arm, answer.type, layout, unassigned, sources)) return null;
      }
    }
    const next = pending?.pop();
    if (next === undefined) break;
    current = next.owner;
    source = next.source;
  }
  if (unassigned.size !== 0) {
    if (role !== "optional" || unassigned.size !== 1 || !admit(scope, "edges")) return null;
    const remainder = unassigned.values().next().value;
    if (remainder === undefined) return null;
    const flags = scope.shape.intrinsicNullishFlags(remainder);
    if (!flags.undefined || flags.null) return null;
  }
  return admit(scope, "facts") ? { kind: "authored-formal-arms", sources } : null;
}

function authoredFormalAnnotation(scope: CaptureScope, task: Extract<CaptureTask, { readonly kind: "type" }>, type: Type): AuthoredFormalArms | null {
  const use = task.originalUse;
  const position = scope.tables.components[task.position];
  if (use === null || !("module" in use) || position?.path !== null || !sameSource(use, position.root)) return null;
  const ast = scope.checked.ast;
  const syntax = admittedTypeUse(scope, use);
  if (syntax === undefined || ast.kindName(syntax) !== "KindUnionType") return null;
  const declaration = ast.parent(syntax);
  if (declaration === undefined || ast.kindName(declaration) !== "KindParameter") return null;
  const parameter = ast.as.AsParameterDeclaration(declaration);
  const owner = ast.parent(declaration);
  if (owner === undefined || parameter?.Type !== syntax || parameter.Initializer !== undefined) return null;
  const role = parameter.QuestionToken !== undefined && parameter.DotDotDotToken === undefined ? "optional"
    : parameter.QuestionToken === undefined && parameter.DotDotDotToken !== undefined ? "rest" : null;
  if (role === null || !admit(scope, "edges")) return null;
  const signature = scope.checker.getSignatureFromDeclaration(owner);
  if (signature === undefined || signature.target !== undefined || signature.mapper !== undefined || signature.composite !== undefined ||
    scope.checker.getSignatureDeclaration(signature) !== owner || !admit(scope, "edges")) return null;
  const answer = sourceType(scope, { kind: "annotation", node: syntax });
  return answer?.type === type && answer.causes.length === 0
    ? authoredCompoundArms(scope, type, syntax, role, () => scope.shape.getUnionOrIntersectionTypes(type)) : null;
}

function undefinedUnionSyntax(scope: CaptureScope, node: Node): UndefinedUnionSyntax | undefined {
  const ast = scope.checked.ast;
  if (ast.kindName(node) !== "KindUnionType") return undefined;
  const arms = ast.as.AsUnionTypeNode(node)?.Types?.Nodes;
  if (arms?.length !== 2) return undefined;
  const first = arms[0];
  const second = arms[1];
  if (first === undefined || second === undefined) return undefined;
  const [absent, parameter] = ast.kindName(first) === "KindUndefinedKeyword" ? [first, second] : [second, first];
  if (ast.kindName(absent) !== "KindUndefinedKeyword" || ast.kindName(parameter) !== "KindTypeReference") return undefined;
  const reference = ast.as.AsTypeReferenceNode(parameter);
  return reference?.TypeName === undefined || reference.TypeArguments !== undefined ? undefined
    : { node, parameter, name: reference.TypeName, absent };
}

function unionArmUse(scope: CaptureScope, type: Type, use: OriginalTypeUse | null, projection: UnionResultUse | null): UnionArmUse | ComposedUnionUse | null {
  const node = projection?.syntax.node ?? (use === null ? undefined : admittedTypeUse(scope, use));
  if (node === undefined) return null;
  let syntax = projection?.syntax ?? undefinedUnionSyntax(scope, node);
  let forwarded: ReturnType<typeof undefinedUnionArms>;
  if (syntax === undefined && scope.checked.ast.kindName(node) === "KindTypeReference") {
    if (!admit(scope, "edges")) return null;
    forwarded = undefinedUnionArms(scope, type);
    if (forwarded === undefined) return null;
    const operand = writtenForwardedOperand(scope, type, node, "union");
    if (operand === undefined) return null;
    syntax = undefinedUnionSyntax(scope, operand);
  }
  if (syntax === undefined || !admit(scope, "edges")) return null;
  const original = projection === null ? type : sourceType(scope, { kind: "signature-return", signature: projection.original })?.type;
  if (original === undefined) return null;
  if (forwarded !== undefined || use === null || "Kind" in use) {
    if (!admit(scope, "edges")) return null;
    const answer = sourceType(scope, { kind: "annotation", node: syntax.node });
    if (answer?.type !== original || answer.causes.length !== 0) return null;
  }
  const arms = forwarded ?? undefinedUnionArms(scope, original);
  if (arms === undefined || !admit(scope, "edges")) return null;
  const symbol = scope.checker.getTypeSymbol(arms.value);
  if (symbol === undefined || scope.checker.getSymbolAtLocation(syntax.name) !== symbol) return null;
  if (scope.tables.mergedParameterOwners?.has(symbol) !== true) {
    const declarations = scope.checker.getSymbolDeclarations(symbol);
    if (declarations.length === 0) return null;
    if (declarations.length === 1) {
      if (!admit(scope, "edges")) return null;
      const declaration = declarations[0];
      if (declaration === undefined || scope.checked.ast.kindName(declaration) !== "KindTypeParameter") return null;
    } else if (classifyMergedParameter(scope, symbol, declarations) === undefined) return null;
  }
  const parameter = sourceType(scope, { kind: "annotation", node: syntax.parameter });
  if (parameter?.type !== arms.value || parameter.causes.length !== 0 || !admit(scope, "edges")) return null;
  const absent = sourceType(scope, { kind: "annotation", node: syntax.absent });
  if (absent?.type !== arms.absent || absent.causes.length !== 0) return null;
  if (projection === null) return { kind: "union-arm", type: arms.value, source: syntax.parameter };
  const receiver = projection.receiver;
  const bound = receiver.slots.get(arms.value);
  if (bound === undefined) return null;
  const composition = bound.composition;
  if (composition !== undefined && composition.type !== bound.argument) return null;
  const selected = undefinedUnionArms(scope, type, composition?.reference);
  if (selected?.value !== (composition?.bare ?? bound.argument) || selected.absent !== arms.absent) return null;
  return composition === undefined ? { kind: "union-arm", type: selected.value, source: bound.source }
    : admit(scope, "facts") ? { ...composition, type } : null;
}

function callbackPayload(scope: CaptureScope, type: Type, optional: boolean): { readonly value: Type; readonly absent: Type | undefined } | undefined {
  return optional ? undefinedUnionArms(scope, type)
    : scope.shape.isUnion(type) || scope.shape.isIntersection(type) ? undefined : { value: type, absent: undefined };
}

function callbackBindingUse(scope: CaptureScope, use: CallbackInputUse, type: Type): CallbackBindingUse | null {
  if (type !== use.selected || !admit(scope, "edges")) return null;
  const source = sourceType(scope, { kind: "annotation", node: use.syntax });
  if (source === undefined || source.causes.length !== 0) return null;
  const old = callbackPayload(scope, use.original, use.optional);
  if (old === undefined || old.value !== source.type || !admit(scope, "edges")) return null;
  const authored = scope.checker.getSignatureFromDeclaration(use.syntax);
  const originals = scope.shape.getCallSignatures(old.value);
  if (originals.length !== 1 || authored === undefined || authored !== originals[0] || authored.target !== undefined ||
    authored.mapper !== undefined || authored.composite !== undefined || authored.typeParameters.length !== 0) return null;
  const applied = callbackPayload(scope, type, use.optional);
  if (applied === undefined || applied.absent !== old.absent || applied.value === old.value || !admit(scope, "edges")) return null;
  const signatures = scope.shape.getCallSignatures(applied.value);
  const selected = signatures[0];
  const origin = selected?.derivation;
  if (signatures.length !== 1 || selected === undefined || selected.target !== authored || selected.mapper === undefined ||
    selected.composite !== undefined || selected.typeParameters.length !== 0 || origin?.kind !== "member" ||
    origin.owner !== applied.value || origin.signatureKind !== "call" || origin.index !== 0 ||
    scope.checker.getSignatureDeclaration(selected) !== use.syntax ||
    scope.shape.getTypeReferenceTarget(applied.value) !== old.value) return null;
  return { kind: "callback", receiver: use.receiver, syntax: use.syntax, type: applied.value, original: authored, selected };
}

function directBinderSource(scope: CaptureScope, bound: ReceiverSlotUse, syntax: Node, parameter: CheckerSymbol | undefined): Node | undefined {
  if (parameter === undefined || scope.checker.getTypeSymbol(bound.parameter) !== parameter || !admit(scope, "edges")) return undefined;
  const authored = sourceType(scope, { kind: "annotation", node: syntax });
  return authored?.type === bound.parameter && authored.causes.length === 0 ? bound.source : undefined;
}

function directResultUse(scope: CaptureScope, use: DirectResultUse, type: Type): DirectResultUse | null {
  if (!admit(scope, "edges")) return null;
  const parameter = scope.checker.getSymbolAtLocation(use.name);
  if (parameter === undefined || !admit(scope, "edges")) return null;
  const original = sourceType(scope, { kind: "signature-return", signature: use.original });
  const bound = original === undefined || original.causes.length !== 0 ? undefined : use.receiver.slots.get(original.type);
  if (bound === undefined || type !== bound.argument) return null;
  const source = directBinderSource(scope, bound, use.syntax, parameter);
  return source === undefined ? null : { ...use, source };
}

interface OriginalIndexInventory {
  readonly rows: readonly TypeIndexInfo[];
  origins: Map<Node, Map<Type, TypeIndexInfo | null>> | null;
}

function originalIndexRow(scope: CaptureScope, inventory: OriginalIndexInventory, declaration: Node, key: Type): TypeIndexInfo | null {
  if (inventory.origins === null) {
    if (!admit(scope, "edges")) return null;
    const origins = new Map<Node, Map<Type, TypeIndexInfo | null>>();
    for (let index = 0; index < inventory.rows.length; index += 1) {
      if (!admit(scope, "edges")) return null;
      const row = inventory.rows[index];
      if (row === undefined) return throwInvariant(invariant("A native index template requires a dense inventory."));
      if (row.declaration === undefined || row.keyType === undefined) continue;
      let byKey = origins.get(row.declaration);
      if (byKey === undefined) origins.set(row.declaration, byKey = new Map());
      byKey.set(row.keyType, byKey.has(row.keyType) ? null : row);
    }
    inventory.origins = origins;
  }
  if (!admit(scope, "edges")) return null;
  return inventory.origins.get(declaration)?.get(key) ?? null;
}

function checkedIndexValueBinder(scope: CaptureScope, target: CheckerSymbol, selected: TypeIndexInfo,
  originals: OriginalIndexInventory, accepts: (type: Type) => boolean):
  { readonly node: Node; readonly type: Type; readonly symbol: CheckerSymbol | undefined } | undefined {
  const { declaration, keyType, readonly } = selected;
  const ast = scope.checked.ast;
  if (declaration === undefined || keyType === undefined ||
    selected.components.length > 1 || selected.components.length === 1 && selected.components[0] !== declaration ||
    !admit(scope, "edges") || ast.kindName(declaration) !== "KindIndexSignature" ||
    ast.hasModifierKind(declaration, "readonly") !== readonly) return undefined;
  const valueNode = ast.typeNode(declaration);
  const name = valueNode === undefined ? undefined : parameterReferenceName(scope, valueNode);
  const parent = ast.parent(declaration);
  if (valueNode === undefined || name === undefined || parent === undefined ||
    scope.checker.getSymbolAtLocation(ast.name(parent)) !== target) return undefined;
  const original = originalIndexRow(scope, originals, declaration, keyType);
  if (original === null || original.readonly !== readonly || original.valueType === undefined || !accepts(original.valueType) ||
    original.components.length > 1 || original.components.length === 1 && original.components[0] !== declaration ||
    !admit(scope, "edges")) return undefined;
  const parameters = ast.parameters(declaration);
  const key = parameters.length === 1 ? ast.typeNode(parameters[0]) : undefined;
  if (key === undefined) return undefined;
  const authored = sourceType(scope, { kind: "annotation", node: key });
  if (authored === undefined || authored.type !== keyType || authored.causes.length !== 0 || !admit(scope, "edges")) return undefined;
  return { node: valueNode, type: original.valueType, symbol: scope.checker.getSymbolAtLocation(name) };
}

function directIndexValueSource(scope: CaptureScope, receiver: ReceiverUse, bound: ReceiverSlotUse, selected: TypeIndexInfo,
  originals: OriginalIndexInventory): Node | undefined {
  const value = checkedIndexValueBinder(scope, receiver.target, selected, originals, type => type === bound.parameter);
  return value === undefined ? undefined : directBinderSource(scope, bound, value.node, value.symbol);
}

function selectedMergedIndexArgument(scope: CaptureScope, reference: Type, selected: TypeIndexInfo):
  { readonly source: Node | null; readonly slot: MergedSlotUse | null } | null {
  const argument = selected.valueType;
  if (argument === undefined || !scope.shape.isTypeReference(reference)) return null;
  const symbol = scope.checker.getTypeSymbol(argument);
  if (symbol === undefined || scope.checker.getSymbolDeclarations(symbol).length < 2 || !admit(scope, "edges")) return null;
  const target = scope.shape.getTypeReferenceTarget(reference);
  const receiver = target === undefined ? undefined : scope.checker.getTypeSymbol(target);
  if (target === undefined || receiver === undefined) return null;
  const original = scope.shape.getStructuredInventory(target, nativeCaptureAdmission(scope));
  if (original.kind !== "complete") return null;
  const authored = checkedIndexValueBinder(scope, receiver, selected, { rows: original.value.indexes, origins: null }, () => true);
  if (authored === undefined || authored.symbol === undefined || scope.checker.getTypeSymbol(authored.type) !== authored.symbol) return null;
  const checked = sourceType(scope, { kind: "annotation", node: authored.node });
  if (checked?.type !== authored.type || checked.causes.length !== 0) return null;
  const selectedSlot = scope.shape.acquireCompletedTypeArgument(reference, authored.type, nativeCaptureAdmission(scope));
  if (selectedSlot.kind !== "complete" || selectedSlot.value !== argument) return null;
  if (authored.type === argument) return { source: authored.node, slot: null };
  const declarations = mergedArgumentGroup(scope, argument);
  return declarations === null ? null : { source: null, slot: { kind: "merged-slot", type: argument, declarations } };
}

function classifyMergedParameter(scope: CaptureScope, symbol: CheckerSymbol, declarations: readonly (Node | undefined)[]):
  ReadonlyMap<Node, Node> | undefined {
  const held = scope.tables.mergedParameterOwners?.get(symbol);
  if (held !== undefined) return held;
  if (!admit(scope, "edges")) return undefined;
  const ast = scope.checked.ast;
  let indexed: Map<Node, Node> | undefined;
  let valueDeclaration: Node | undefined;
  let hasValueBinding = false;
  let nonParameter = false;
  for (let index = 0; index < declarations.length; index += 1) {
    if (!admit(scope, "edges")) return undefined;
    const declaration = declarations[index];
    if (declaration === undefined) return throwInvariant(invariant("A native declaration group cannot contain an absent row."));
    const kind = ast.kindName(declaration);
    if (kind === "KindParameter" || kind === "KindVariableDeclaration" || kind === "KindBindingElement" || kind === "KindFunctionDeclaration") {
      if (!admit(scope, "edges")) return undefined;
      const name = ast.name(declaration);
      if (name !== undefined && scope.checker.getSymbolAtLocation(name) === symbol) {
        if (!admit(scope, "edges")) return undefined;
        if (scope.checker.getSymbolValueDeclaration(symbol) === declaration) valueDeclaration = declaration;
        hasValueBinding = true;
        continue;
      }
    }
    const isParameter = kind === "KindTypeParameter";
    if (isParameter ? nonParameter : indexed !== undefined)
      throw new TypeError("front: a merged type parameter requires its actual selected declaration association");
    if (!isParameter) {
      nonParameter = true;
      continue;
    }
    const owner = ast.parent(declaration);
    if (owner === undefined || indexed?.has(owner) === true)
      return throwInvariant(invariant("A merged type parameter requires distinct actual enclosing declarations."));
    (indexed ??= new Map()).set(owner, declaration);
  }
  if (indexed === undefined) return undefined;
  if (hasValueBinding) {
    if (!admit(scope, "edges")) return undefined;
    const entry = indexed.entries().next();
    if (valueDeclaration === undefined || entry.done || indexed.size !== 1)
      return throwInvariant(invariant("A value binding requires its own checker declaration and type-space binder."));
    const [owner, binder] = entry.value;
    if (ast.kindName(valueDeclaration) === "KindParameter") {
      if (ast.parent(valueDeclaration) !== owner)
        return throwInvariant(invariant("The value formal and its type-space binder must belong to the same callable."));
    } else {
      const body = ast.body(owner);
      let within: Node | undefined = valueDeclaration;
      while (within !== undefined && within !== body) {
        if (!admit(scope, "edges")) return undefined;
        within = ast.parent(within);
      }
      if (within === undefined) return throwInvariant(invariant("The local value and its type-space binder must belong to the same callable."));
    }
    if (!admit(scope, "edges")) return undefined;
    const name = ast.name(binder);
    if (name === undefined || scope.checker.getSymbolAtLocation(name) !== symbol)
      return throwInvariant(invariant("The selected type-space binder must declare the original checker symbol."));
  }
  (scope.tables.mergedParameterOwners ??= new Map()).set(symbol, indexed);
  return indexed;
}

function selectMergedParameter(scope: CaptureScope, symbol: CheckerSymbol, declarations: readonly (Node | undefined)[],
  source: Node | undefined): Node | undefined {
  if (source === undefined || !admit(scope, "edges")) return undefined;
  const ast = scope.checked.ast;
  const name = parameterReferenceName(scope, source);
  if (name === undefined || scope.checker.getSymbolAtLocation(name) !== symbol) return undefined;
  const byOwner = classifyMergedParameter(scope, symbol, declarations);
  if (byOwner === undefined) return undefined;
  let selected: Node | undefined;
  for (let node: Node | undefined = source; node !== undefined; node = ast.parent(node)) {
    if (!admit(scope, "edges")) return undefined;
    const declaration = byOwner.get(node);
    if (declaration === undefined) continue;
    if (selected !== undefined)
      return throwInvariant(invariant("The actual type occurrence cannot belong to competing declarations of one merged parameter."));
    selected = declaration;
  }
  return selected;
}

function captureAuthoredAnnotation(scope: CaptureScope, node: Node, source: RawNodeRef,
  selected?: Type, literal: LiteralTupleUse | null = null, implemented = false): RawTypeId | null {
  return rawType(scope, () => {
    const authored = sourceType(scope, { kind: "annotation", node });
    if (scope.meter.refusal !== null) return undefined;
    if (authored === undefined || selected !== undefined && authored.type !== selected || literal !== null && authored.type !== literal.original)
      return throwInvariant(invariant("An authored annotation must agree with its actual checked answer."));
    if (implemented && (!admit(scope, "edges") || authored.causes.length === 0 && !retainInterfaceReceiver(scope, authored.type))) return undefined;
    return authored;
  }, component(scope, source, null), source, literal, scope.numericLiterals.has(node) ? node : null);
}

function authoredOperatorOperand(scope: CaptureScope, child: Node | undefined, selected: Type | undefined): RawTypeId | null {
  if (!admit(scope, "edges")) return null;
  const source = child === undefined ? null : referenceTo(scope, scope.program, child);
  if (scope.meter.refusal !== null) return null;
  if (child === undefined || source === null) return throwInvariant(invariant("A dependent operator requires its actual admitted operand syntax."));
  return captureAuthoredAnnotation(scope, child, source, selected);
}

type SelectedIndex = {
  readonly form: Extract<RawTypeForm, { kind: "indexed-access" | "indexed-alias-dependency" }>;
  readonly alias: Extract<RawCheckedType["alias"], { kind: "available" }>["value"];
};

function selectedOperand(scope: CaptureScope, parent: RawComponent, value: Type, step: RawComponentStep,
  indexedObject = false, binding: MergedSlotUse | ComposedUnionUse | DeclaredArgumentsUse | SelectedMethodTuple | null = null): RawTypeId | null {
  if (!admit(scope, "edges")) return null;
  const occurrence = appendComponent(scope, parent, step);
  if (occurrence === null) return null;
  const role = (value.flags & TypeFlagsIndexedAccess) !== 0 ? "indexed-result"
    : indexedObject && scope.shape.isTuple(value) ? "indexed-tuple-object" : null;
  const use: ProjectedOperandUse | MergedSlotUse | ComposedUnionUse | DeclaredArgumentsUse | null =
    binding ?? (role === null ? null : { kind: "projected-operand", type: value, role });
  return rawType(scope, () => withoutTypeCause(value), occurrence, null, use);
}

function selectedIndexedType(scope: CaptureScope, type: Type, componentId: RawComponentId,
  projection: ProjectedOperandUse | null, backedge = false): SelectedIndex | null {
  if (!admit(scope, "edges")) return null;
  const operands = scope.shape.getIndexedAccessComponents(type);
  if (operands === undefined)
    throw new TypeError("front: an indexed result requires its actual native operands");
  if (!admit(scope, "edges")) return null;
  const componentRoot = scope.tables.components[componentId];
  if (componentRoot === undefined) return throwInvariant(invariant("A selected indexed answer requires its actual result component."));
  const application = type.alias === undefined ? undefined : nativeAliasApplication(scope, type, scope.shape.acquireTypeAliasApplication);
  if (scope.meter.refusal !== null) return null;
  let selected: { readonly declaration: RawNodeRef; readonly operator: RawNodeRef;
    readonly recursive: boolean; readonly native: RetainedTypeAliasApplication } | null = null;
  if (application === undefined) {
    if (type.alias !== undefined || projection?.role !== "indexed-result" || projection.type !== type)
      throw new TypeError("front: the selected indexed answer requires its actual retained indexed alias application");
  } else {
    if (application.result !== type || scope.checked.ast.kindName(application.typeNode) !== "KindIndexedAccessType")
      throw new TypeError("front: the selected indexed answer requires its actual retained indexed alias application");
    const declaration = referenceTo(scope, scope.program, application.declaration);
    const operator = referenceTo(scope, scope.program, application.typeNode);
    if (scope.meter.refusal !== null) return null;
    if (declaration === null || operator === null)
      return throwInvariant(invariant("A selected indexed application requires its actual source declaration and operator."));
    if (!admit(scope, "edges")) return null;
    selected = { declaration, operator, recursive: scope.tables.activeIndexedAliases.has(application.declaration), native: application };
  }
  if (backedge && selected?.recursive !== true)
    throw new TypeError("front: a recursive indexed result requires its actual qualified application dependency");
  let form: SelectedIndex["form"];
  if (selected?.recursive === true) form = { kind: "indexed-alias-dependency", operator: selected.operator };
  else {
    const declaration = selected?.native.declaration;
    if (declaration !== undefined) scope.tables.pending.push({ kind: "indexed-alias-scope", declaration, enter: false });
    const object = selectedOperand(scope, componentRoot, operands.objectType, { kind: "projection-source" }, true);
    if (object === null) return null;
    const index = selectedOperand(scope, componentRoot, operands.indexType, { kind: "projection-index" });
    if (index === null) return null;
    if (declaration !== undefined) scope.tables.pending.push({ kind: "indexed-alias-scope", declaration, enter: true });
    form = { kind: "indexed-access", operator: selected?.operator ?? null, object, index };
  }
  if (selected === null) return { form, alias: null };
  const { declaration, native } = selected;
  const arguments_: { parameter: RawNodeRef; type: RawTypeId }[] = [];
  for (let ordinal = 0; ordinal < native.bindings.length; ordinal += 1) {
    if (!admit(scope, "facts") || !admit(scope, "edges")) return null;
    const binding = native.bindings[ordinal];
    if (binding === undefined) return throwInvariant(invariant("A selected alias application requires its complete ordered argument vector."));
    const parameter = referenceTo(scope, scope.program, binding.declaration);
    if (scope.meter.refusal !== null) return null;
    if (parameter === null) return throwInvariant(invariant("A selected alias argument requires its actual admitted parameter."));
    const argument = selectedOperand(scope, componentRoot, binding.argument, { kind: "type-argument", declaration, index: ordinal });
    if (argument === null) return null;
    arguments_.push({ parameter, type: argument });
  }
  return { form, alias: { declaration, arguments: arguments_ } };
}

function projectedConditional(scope: CaptureScope, type: Type, parent: RawComponent, member: RawNodeRef | null): RawTypeForm | null {
  if (!admit(scope, "edges")) return null;
  const answer = scope.shape.getConditionalComponents(type);
  if (answer === undefined)
    throw new TypeError("front: a projected conditional requires its actual native components");
  const { declaration, checkType, extendsType, trueBranch, falseBranch, distributive } = answer;
  const ast = scope.checked.ast;
  if (member === null && answer.inferParameters.length !== 0)
    throw new TypeError("front: a selected conditional key cannot borrow a local inference binder");
  if (member !== null) {
    if (!admit(scope, "edges")) return null;
    let annotation = ast.typeNode(admittedTypeUse(scope, member));
    while (annotation !== undefined && ast.kindName(annotation) === "KindParenthesizedType") {
      if (!admit(scope, "edges")) return null;
      annotation = ast.as.AsParenthesizedTypeNode(annotation)?.Type;
    }
    if (annotation !== declaration)
      throw new TypeError("front: a conditional property component requires its actual authored operator");
    if (answer.application === null) {
      if (!admit(scope, "edges")) return null;
      const original = sourceType(scope, { kind: "annotation", node: declaration });
      if (scope.meter.refusal !== null) return null;
      if (original?.type !== type || original.causes.length !== 0)
        throw new TypeError("front: a selected conditional property component requires its exact retained application");
    }
  }
  const syntax = ast.as.AsConditionalTypeNode(declaration);
  if (syntax === undefined) return throwInvariant(invariant("A projected conditional requires its actual source operator."));
  const operator = referenceTo(scope, scope.program, declaration);
  if (scope.meter.refusal !== null) return null;
  if (operator === null) return throwInvariant(invariant("A projected conditional requires its actual admitted operator."));
  const inferParameters = conditionalBinders(scope, syntax.ExtendsType, answer.inferParameters);
  if (inferParameters === null) return null;
  const authored = member !== null && answer.application === null;
  const check = authored ? authoredOperatorOperand(scope, syntax.CheckType, checkType)
    : selectedOperand(scope, parent, checkType, { kind: "projection-source" });
  if (check === null) return null;
  const extended = authored ? authoredOperatorOperand(scope, syntax.ExtendsType, extendsType)
    : selectedOperand(scope, parent, extendsType, { kind: "projection-extends" });
  if (extended === null) return null;
  const branch = (child: Node | undefined, selected: Type | undefined, step: "projection-when-true" | "projection-when-false"):
    RawConditionalBranch | null => {
    if (authored) {
      const authored = authoredOperatorOperand(scope, child, selected);
      return authored === null ? null : { kind: "ready", type: authored };
    }
    if (selected !== undefined) {
      const captured = selectedOperand(scope, parent, selected, { kind: step });
      return captured === null ? null : { kind: "ready", type: captured };
    }
    if (member === null || answer.application === null)
      throw new TypeError("front: a projected conditional key requires both available native branch inputs");
    if (!admit(scope, "facts") || !admit(scope, "edges")) return null;
    const source = child === undefined ? null : referenceTo(scope, scope.program, child);
    if (scope.meter.refusal !== null) return null;
    if (source === null) return throwInvariant(invariant("A deferred conditional branch requires its actual source occurrence."));
    return { kind: "deferred", source };
  };
  const whenTrue = branch(syntax.TrueType, trueBranch?.type, "projection-when-true");
  if (whenTrue === null) return null;
  const whenFalse = branch(syntax.FalseType, falseBranch?.type, "projection-when-false");
  if (whenFalse === null) return null;
  let application: { parameter: RawNodeRef; type: RawTypeId }[] | null = null;
  if (answer.application !== null) {
    application = [];
    for (let index = 0; index < answer.application.length; index += 1) {
      if (!admit(scope, "facts") || !admit(scope, "edges")) return null;
      const binding = answer.application[index];
      if (binding === undefined) return throwInvariant(invariant("A projected conditional retains every actual outer binding."));
      const parameter = referenceTo(scope, scope.program, binding.declaration);
      if (scope.meter.refusal !== null) return null;
      if (parameter === null) return throwInvariant(invariant("A projected conditional argument retains its actual parameter."));
      const argument = selectedOperand(scope, parent, binding.argument, { kind: "projection-argument", index });
      if (argument === null) return null;
      application.push({ parameter, type: argument });
    }
  }
  return { kind: "conditional", operator, check, extends: extended, whenTrue, whenFalse, distributive, inferParameters, application };
}

function conditionalBinders(scope: CaptureScope, pattern: Node | undefined, parameters: readonly Type[]): readonly RawNodeRef[] | null {
  const result: RawNodeRef[] = [];
  const ast = scope.checked.ast;
  for (let index = 0; index < parameters.length; ++index) {
    if (!admit(scope, "facts") || !admit(scope, "edges")) return null;
    const parameter = parameters[index];
    const symbol = parameter === undefined ? undefined : scope.checker.getTypeSymbol(parameter);
    const declarations = symbol === undefined ? [] : scope.checker.getSymbolDeclarations(symbol);
    const declaration = declarations[0];
    const inference = ast.parent(declaration);
    if (declarations.length !== 1 || declaration === undefined || ast.kindName(declaration) !== "KindTypeParameter"
      || inference === undefined || ast.as.AsInferTypeNode(inference)?.TypeParameter !== declaration || pattern === undefined)
      return throwInvariant(invariant("A conditional binder requires its actual InferType parameter declaration."));
    let owner: Node | undefined = inference;
    while (owner !== undefined && owner !== pattern) {
      if (!admit(scope, "edges")) return null;
      if (ast.kindName(owner) === "KindConditionalType")
        return throwInvariant(invariant("A conditional binder belongs to its actual nearest extends pattern."));
      owner = ast.parent(owner);
    }
    if (owner !== pattern) return throwInvariant(invariant("A direct conditional binder belongs to its actual extends pattern."));
    const reference = referenceTo(scope, scope.program, declaration);
    if (scope.meter.refusal !== null) return null;
    if (reference === null) return throwInvariant(invariant("A conditional inference binder needs an admitted original declaration."));
    result.push(reference);
  }
  return result;
}

function deferredAliasApplication(scope: CaptureScope, type: Type, parent: RawComponent,
  syntax: Node | undefined): RawTypeForm | null {
  const ast = scope.checked.ast;
  const reference = ast.kindName(syntax) === "KindTypeReference" ? ast.as.AsTypeReferenceNode(syntax) : undefined;
  if (syntax !== undefined && reference === undefined || syntax === undefined && type.alias === undefined) return null;
  if (!admit(scope, "edges")) return null;
  const authoredParent = reference === undefined ? undefined : ast.parent(syntax);
  const enclosing = ast.kindName(authoredParent) === "KindTypeAliasDeclaration" && ast.typeNode(authoredParent) === syntax
    ? scope.checker.getSymbolAtLocation(ast.name(authoredParent)) : undefined;
  const written = reference === undefined ? undefined : scope.checker.getSymbolAtLocation(reference.TypeName);
  let forwarding: { readonly owner: Node; readonly arguments: readonly { readonly source: Node; readonly argument: Type }[] } | null = null;
  if (reference !== undefined && written !== undefined && enclosing !== undefined && enclosing !== written
    && type.alias?.symbol === enclosing && ast.typeParameters(authoredParent).length !== 0) {
    if (!admit(scope, "edges")) return null;
    const declarations = scope.checker.getSymbolDeclarations(written);
    const candidate = declarations[0];
    const operands = reference.TypeArguments?.Nodes;
    if (declarations.length === 1 && candidate !== undefined && ast.kindName(candidate) === "KindTypeAliasDeclaration" &&
      operands !== undefined && operands.length === ast.typeParameters(candidate).length) {
      const actual = sourceType(scope, { kind: "annotation", node: syntax });
      if (scope.meter.refusal !== null) return null;
      if (actual?.type === type && actual.causes.length === 0) {
        if (!admit(scope, "facts")) return null;
        const inputs: { source: Node; argument: Type }[] = [];
        let open = false;
        for (let index = 0; index < operands.length; ++index) {
          if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
          const source = operands[index];
          if (source === undefined) return null;
          const checked = sourceType(scope, { kind: "annotation", node: source });
          if (checked === undefined || checked.causes.length !== 0) return null;
          if (!open) {
            if (!admit(scope, "edges")) return null;
            const owners = scope.checker.getSymbolDeclarations(scope.checker.getTypeSymbol(checked.type));
            open = (checked.type.flags & (TypeFlagsConditional | TypeFlagsIndexedAccess)) !== 0
              || owners.length === 1 && ast.kindName(owners[0]) === "KindTypeParameter";
          }
          inputs.push({ source, argument: checked.type });
        }
        if (open) forwarding = { owner: candidate, arguments: inputs };
      }
    }
  }
  const conditional = forwarding === null && (type.flags & TypeFlagsConditional) !== 0;
  const answer = conditional ? scope.shape.getConditionalComponents(type) : undefined;
  const nativeAcquisition = reference !== undefined && (type.flags & TypeFlagsIndexedAccess) !== 0
    ? scope.shape.acquireTypeAliasApplication : scope.shape.acquireDeferredTypeAliasApplication;
  const retained = conditional || forwarding !== null ? undefined
    : nativeAliasApplication(scope, type, nativeAcquisition);
  if (scope.meter.refusal !== null) return null;
  const definition = forwarding === null ? answer?.declaration ?? retained?.typeNode : ast.typeNode(forwarding.owner);
  const owner = forwarding?.owner ?? retained?.declaration ?? ast.parent(definition);
  if (owner === undefined || definition === undefined || ast.kindName(owner) !== "KindTypeAliasDeclaration" || ast.typeNode(owner) !== definition)
    return null;
  if (reference !== undefined) {
    if (!admit(scope, "edges")) return null;
    const declared = scope.checker.getSymbolAtLocation(ast.name(owner));
    if (written === undefined || declared === undefined || written !== declared) return null;
    if (forwarding === null) {
      const actual = sourceType(scope, { kind: "annotation", node: syntax });
      if (actual?.type !== type || actual.causes.length !== 0) return null;
    }
  }
  const parameters = ast.typeParameters(owner);
  const annotations = reference?.TypeArguments?.Nodes;
  const explicitConditional = answer !== undefined && annotations?.length === parameters.length;
  let native = answer?.application ?? retained?.bindings ?? null;
  if (forwarding === null && !explicitConditional && (reference === undefined || native === null)) {
    if (!admit(scope, "edges")) return null;
    const actual = retained ?? nativeAliasApplication(scope, type, scope.shape.acquireTypeAliasApplication);
    if (scope.meter.refusal !== null) return null;
    if (actual?.result !== type || actual.declaration !== owner || actual.typeNode !== definition) return null;
    native = actual.bindings;
  }
  if (!explicitConditional && (forwarding?.arguments.length ?? native?.length) !== parameters.length) return null;
  const declaration = referenceTo(scope, scope.program, owner);
  if (scope.meter.refusal !== null) return null;
  if (declaration === null) return throwInvariant(invariant("An open alias must retain its actual admitted declaration."));
  const arguments_: RawTypeId[] = [];
  for (let index = 0; index < parameters.length; ++index) {
    if (!admit(scope, "facts") || !admit(scope, "edges")) return null;
    const row = native?.[index];
    const authoredInput = forwarding?.arguments[index];
    const source = authoredInput?.source ?? annotations?.[index];
    const formal = parameters[index];
    if (authoredInput === undefined && (formal === undefined || (row === undefined ? !explicitConditional : row.declaration !== formal)))
      return throwInvariant(invariant("An open alias application must pair its actual ordered formal declarations."));
    let argument = authoredInput?.argument ?? row?.argument;
    if (source !== undefined && authoredInput === undefined) {
      const actual = sourceType(scope, { kind: "annotation", node: source });
      if (scope.meter.refusal !== null) return null;
      if (actual === undefined || actual.causes.length !== 0 || argument !== undefined && actual.type !== argument) return null;
      if (explicitConditional) argument = actual.type;
    }
    if (argument === undefined) return throwInvariant(invariant("An open alias application must retain its actual argument."));
    const step: RawComponentStep = { kind: "argument-place", index };
    let captured: RawTypeId | null;
    if (source === undefined) captured = selectedOperand(scope, parent, argument, step);
    else {
      const authored = referenceTo(scope, scope.program, source);
      if (scope.meter.refusal !== null) return null;
      if (authored === null) return throwInvariant(invariant("A written alias argument requires its actual numbered operand."));
      captured = rawType(scope, () => withoutTypeCause(argument), appendComponent(scope, parent, step), authored);
    }
    if (captured === null) return null;
    arguments_.push(captured);
  }
  return { kind: "alias-application", declaration, arguments: arguments_ };
}

type TypeInterfaceApplication =
  Extract<ReturnType<TypeShapeQueries["acquireInterfaceApplication"]>, { readonly kind: "complete" }>["value"];

function nativeInterfaceDeclarations(scope: CaptureScope, target: Type): readonly [Node, ...Node[]] | undefined | null {
  if (!admit(scope, "edges")) return null;
  const capture = scope.tables.interfaceCapture;
  const known = capture.declarations?.get(target);
  if (known !== undefined) return known;
  const result = scope.shape.acquireInterfaceDeclarations(target, nativeCaptureAdmission(scope));
  if (result.kind === "refused" && result.stop === scope.meter.refusal) return null;
  if (result.kind === "unavailable") return undefined;
  if (result.kind !== "complete") return throwInvariant(invariant("A declaration acquisition must retain its actual refusal."));
  if (!admit(scope, "facts", capture.declarations === null ? 2 : 1)) return null;
  (capture.declarations ??= new Map()).set(target, result.value);
  return result.value;
}

function readInterfaceApplication(scope: CaptureScope, type: Type, expected?: Type): TypeInterfaceApplication | null | undefined {
  if (!admit(scope, "edges")) return null;
  const capture = scope.tables.interfaceCapture;
  const known = capture.applications?.get(type);
  if (known !== undefined) return expected === undefined || known.target === expected ? known : undefined;
  const target = expected ?? scope.shape.getTypeReferenceTarget(type) ?? type;
  const declarations = nativeInterfaceDeclarations(scope, target);
  if (declarations === null || declarations === undefined) return declarations;
  const result = scope.shape.acquireInterfaceApplication(type, target, nativeCaptureAdmission(scope));
  if (result.kind === "complete") {
    if (result.value.source !== type || result.value.target !== target)
      return throwInvariant(invariant("A native interface must borrow its actual source and target application."));
    if (!admit(scope, "facts", capture.applications === null ? 2 : 1)) return null;
    (capture.applications ??= new Map()).set(type, result.value);
    return result.value;
  }
  if (result.kind === "refused" && result.stop === scope.meter.refusal) return null;
  if (result.kind === "unavailable") return undefined;
  return throwInvariant(invariant("A native interface must retain its actual application refusal."));
}

function nativeInterfaceApplication(scope: CaptureScope, type: Type): TypeInterfaceApplication | null {
  const application = readInterfaceApplication(scope, type);
  return application === undefined
    ? throwInvariant(invariant("A native interface must borrow its actual native declaration application."))
    : application;
}

function mergedArgumentGroup(scope: CaptureScope, argument: Type): readonly [RawNodeRef, ...RawNodeRef[]] | null {
  if (!admit(scope, "edges")) return null;
  const symbol = scope.checker.getTypeSymbol(argument);
  if (symbol === undefined) return null;
  return parameterGroup(scope, symbol, 2);
}

function parameterGroup(scope: CaptureScope, binder: CheckerSymbol, minimum: 1 | 2): readonly [RawNodeRef, ...RawNodeRef[]] | null {
  const declarations = scope.checker.getSymbolDeclarations(binder);
  if (declarations.length < minimum) return null;
  let result: [RawNodeRef, ...RawNodeRef[]] | null = null;
  for (let index = 0; index < declarations.length; ++index) {
    if (!admit(scope, "edges")) return null;
    const node = declarations[index];
    if (node === undefined || scope.checked.ast.kindName(node) !== "KindTypeParameter") return null;
    const reference = referenceTo(scope, scope.program, node);
    if (scope.meter.refusal !== null) return null;
    if (reference === null) return throwInvariant(invariant("A native parameter group requires its actual admitted declarations."));
    if (!admit(scope, "facts", result === null ? 2 : 1)) return null;
    if (result === null) result = [reference];
    else result.push(reference);
  }
  return result;
}

function activeMergedSlot(scope: CaptureScope, type: Type, symbol: CheckerSymbol): RawTypeForm | null {
  for (const inventory of scope.tables.activeMergedInventories.values()) {
    if (!admit(scope, "edges")) return null;
    const arguments_ = scope.shape.getTypeReferenceArgumentInfos(inventory);
    if (arguments_ === undefined) continue;
    for (const slot of arguments_) {
      if (!admit(scope, "edges")) return null;
      if (slot.parameter !== type) continue;
      const declarations = parameterGroup(scope, symbol, 2);
      if (scope.meter.refusal !== null) return null;
      if (declarations === null)
        return throwInvariant(invariant("An active merged slot must retain its actual admitted parameter group."));
      return captureMergedParameter(scope, declarations);
    }
  }
  return null;
}

function restArgumentForSlot(rest: ReceiverUse | DeclaredRestUse | null, selected: TypeReferenceArgumentInfo): ComposedUnionUse | DeclaredArgumentsUse | null {
  if (rest === null || selected.scope !== "local" || selected.argument.alias !== undefined) return null;
  if (rest.kind === "declared-rest") return rest.slot.parameter === selected.parameter && rest.slot.argument === selected.argument ? rest.argument : null;
  const slot = rest.slots.get(selected.parameter);
  return slot?.parameter === selected.parameter && slot.argument === selected.argument && slot.composition?.type === selected.argument
    ? slot.composition : null;
}

function retainInterfaceGroup(scope: CaptureScope, application: TypeInterfaceApplication): RawInterfaceGroup | null {
  const { byTarget, rows } = scope.tables.interfaceGroups;
  const { target, arguments: nativeArguments } = application;
  const known = byTarget.get(target);
  if (known !== undefined) return known;
  const { interfaceCapture } = scope.tables;
  const register = (evidence: RawInterfaceGroupEvidence): RawInterfaceGroup => {
    const group: RawInterfaceGroup = { ordinal: rows.length, evidence };
    byTarget.set(target, group);
    rows.push(group);
    return group;
  };
  if (!admit(scope, "edges")) return null;
  const recorded = interfaceCapture.groups?.get(target);
  if (recorded !== undefined) return admit(scope, "facts", 3) ? register(recorded) : null;
  const nativeDeclarations = interfaceCapture.declarations?.get(target);
  if (nativeDeclarations === undefined)
    return throwInvariant(invariant("An interface application must retain its actual declarations."));
  if (!admit(scope, "facts", interfaceCapture.groups === null ? 8 : 7)) return null;
  const captureDeclaration = (index: number): RawNodeRef | null => {
    if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
    const source = nativeDeclarations[index];
    const reference = source === undefined ? null : referenceTo(scope, scope.program, source);
    if (scope.meter.refusal !== null) return null;
    if (reference === null) return throwInvariant(invariant("An interface recipe requires every actual declaration."));
    return reference;
  };
  const first = captureDeclaration(0);
  if (first === null) return null;
  const declarations: [RawNodeRef, ...RawNodeRef[]] = [first];
  for (let index = 1; index < nativeDeclarations.length; ++index) {
    const reference = captureDeclaration(index);
    if (reference === null) return null;
    declarations.push(reference);
  }
  const slots: RawInterfaceGroupEvidence["slots"][number][] = [];
  for (let index = 0; index < nativeArguments.length; ++index) {
    if (!admit(scope, "facts") || !admit(scope, "edges")) return null;
    const selected = nativeArguments[index];
    const binder = selected === undefined ? undefined : scope.checker.getTypeSymbol(selected.parameter);
    if (selected === undefined || binder === undefined)
      return throwInvariant(invariant("A merged interface slot needs its actual parameter symbol."));
    const parameters = parameterGroup(scope, binder, 1);
    if (scope.meter.refusal !== null) return null;
    if (parameters === null)
      return throwInvariant(invariant("A merged interface slot must retain its actual admitted parameter declarations."));
    slots.push({ scope: selected.scope, parameters });
  }
  const evidence: RawInterfaceGroupEvidence = { declarations, slots };
  (interfaceCapture.groups ??= new Map()).set(target, evidence);
  return register(evidence);
}

function captureDeclaredInterfaceGroup(scope: CaptureScope, declaration: Node): boolean {
  if (!admit(scope, "edges")) return false;
  const name = scope.checked.ast.name(declaration);
  const symbol = scope.checker.getSymbolAtLocation(name);
  if (symbol === undefined) return true;
  const source = scope.checker.getSymbolDeclarations(symbol);
  if (source.length < 2) return true;
  const checked = sourceType(scope, { kind: "expression", node: name });
  if (scope.meter.refusal !== null) return false;
  if (checked === undefined || scope.checker.getTypeSymbol(checked.type) !== symbol)
    return throwInvariant(invariant("An interface declaration must retain its actual native instance target."));
  const target = scope.shape.getTypeReferenceTarget(checked.type) ?? checked.type;
  const declarations = nativeInterfaceDeclarations(scope, target);
  if (declarations === null) return false;
  if (declarations === undefined) {
    for (let index = 0; index < source.length; ++index) {
      if (!admit(scope, "edges")) return false;
      const fragment = source[index];
      if (fragment === undefined) return throwInvariant(invariant("A type's declaration inventory cannot contain an absent row."));
      if (scope.checked.ast.kindName(fragment) === "KindClassDeclaration") return true;
    }
    return throwInvariant(invariant("An interface declaration must retain its actual native declaration inventory."));
  }
  if (declarations.length < 2) return true;
  const application = nativeInterfaceApplication(scope, target);
  return application !== null && retainInterfaceGroup(scope, application) !== null;
}

function captureMergedParameter(scope: CaptureScope, declarations: readonly [RawNodeRef, ...RawNodeRef[]]): RawTypeForm | null {
  if (!admit(scope, "edges")) return null;
  const ast = scope.checked.ast;
  const parameter = admittedTypeUse(scope, declarations[0]);
  const owner = ast.parent(parameter);
  if (ast.kindName(parameter) !== "KindTypeParameter" || ast.kindName(owner) !== "KindInterfaceDeclaration")
    return throwInvariant(invariant("A symbolic merged parameter must retain its actual interface owner."));
  if (!admit(scope, "edges")) return null;
  const symbol = scope.checker.getSymbolAtLocation(ast.name(owner));
  const target = symbol === undefined ? undefined : scope.checker.getDeclaredTypeOfSymbol(symbol);
  if (target === undefined) return throwInvariant(invariant("A symbolic merged parameter requires its independently declared target."));
  let sourceGroup = scope.tables.interfaceGroups.byTarget.get(target);
  if (sourceGroup === undefined) {
    const application = nativeInterfaceApplication(scope, target);
    if (application === null) return null;
    const retained = retainInterfaceGroup(scope, application);
    if (retained === null) return null;
    sourceGroup = retained;
  }
  for (let index = 0; index < sourceGroup.evidence.slots.length; ++index) {
    if (!admit(scope, "edges")) return null;
    const slot = sourceGroup.evidence.slots[index];
    if (slot === undefined) return throwInvariant(invariant("A retained merged group must have dense native slots."));
    if (slot.scope !== "local" || slot.parameters.length !== declarations.length) continue;
    let agrees = true;
    for (let position = 0; position < declarations.length; ++position) {
      if (!admit(scope, "edges")) return null;
      const expected = declarations[position];
      if (expected === undefined || !sameSource(slot.parameters[position], expected)) { agrees = false; break; }
    }
    if (agrees) return { kind: "merged-slot-parameter", declarations: slot.parameters };
  }
  return throwInvariant(invariant("A symbolic merged parameter must match a complete independently declared native slot."));
}

function bindsWrittenTypeTarget(scope: CaptureScope, name: Node, target: CheckerSymbol | undefined): boolean {
  if (target === undefined) return false;
  let selected = scope.checker.getSymbolAtLocation(name);
  let visited: Set<CheckerSymbol> | null = null;
  while (selected !== undefined && selected !== target) {
    if (!admit(scope, "edges") || visited?.has(selected) === true) return false;
    const step = scope.checker.getAliasStep(selected);
    if (step?.kind !== "symbol") return false;
    if (!admit(scope, "facts", visited === null ? 2 : 1)) return false;
    (visited ??= new Set()).add(selected);
    selected = step.symbol;
  }
  return selected === target;
}

function authoredNativeArrayElement(scope: CaptureScope, syntax: Node | undefined, type: Type, target: CheckerSymbol,
  inputs: readonly TypeReferenceArgumentInfo[]): DeclaredArgumentUse | null {
  if (syntax === undefined || !admit(scope, "edges")) return null;
  const bare = unparenthesizedType(scope, syntax);
  if (bare === undefined) return null;
  const bracketed = writtenBracketedElement(scope, bare);
  const named = bracketed === undefined ? unaryTypeReference(scope, bare) : undefined;
  const element = bracketed ?? named?.argument;
  const slot = inputs[0];
  if (element === undefined || slot?.scope !== "local" || named !== undefined && !bindsWrittenTypeTarget(scope, named.name, target))
    return null;
  const parent = sourceType(scope, { kind: "annotation", node: syntax });
  if (parent?.type !== type || parent.causes.length !== 0) return null;
  const child = sourceType(scope, { kind: "annotation", node: element });
  return child?.type === slot.argument && child.causes.length === 0 && admit(scope, "facts")
    ? { authored: element, selected: element, argument: slot.argument } : null;
}

function retainInterfaceDescription(scope: CaptureScope, application: TypeInterfaceApplication): RawInterfaceGroup | null {
  if (!admit(scope, "facts")) return null;
  const group = retainInterfaceGroup(scope, application);
  if (group === null) return null;
  if (!admit(scope, "edges")) return null;
  const { target } = application;
  if (scope.tables.interfaceCapture.descriptions?.has(target) !== true &&
    !scope.tables.interfaceDescriptions.has(target)) {
    if (!admit(scope, "facts", 3)) return null;
    const anchor = component(scope, group.evidence.declarations[0], null);
    const description = rawType(scope, () => withoutTypeCause(target), anchor, null,
      { kind: "interface-description", target });
    if (description === null) return null;
    scope.tables.interfaceDescriptions.set(target, { group, shape: description });
  }
  return group;
}

function classDescriptionTemplate(scope: CaptureScope, target: Type, type: Type, current: RawTypeId,
  owner: RawNodeRef, facet: RawClassDescription["facet"]): RawTypeId | "completed" | null {
  if (!admit(scope, "edges")) return null;
  const { tables } = scope;
  const existing = tables.classDescriptions?.get(target);
  if (existing !== undefined) {
    if (!sameSource(existing.owner, owner) || existing.facet !== facet)
      return throwInvariant(invariant("A class description must retain the actual owner and facet of its native target."));
    return existing.template;
  }
  if (tables.interfaceCapture.descriptions?.has(target) === true) return "completed";
  if (!admit(scope, "facts", tables.classDescriptions === null ? 3 : 2)) return null;
  const template = target === type ? current : rawType(scope, () => withoutTypeCause(target), component(scope, owner, null), null);
  if (template === null) return null;
  (tables.classDescriptions ??= new Map()).set(target, { owner, facet, template });
  return template;
}

function mergedInterfaceDependency(scope: CaptureScope, position: RawComponentId, application: TypeInterfaceApplication,
  rest: ReceiverUse | DeclaredRestUse | null, source: OriginalTypeUse | null, selectedType: Type,
  method: SelectedMethodArrayResult | null): RawTypeForm | null {
  const { target, arguments: nativeArguments, nativeArrayReadonly } = application;
  const group = retainInterfaceDescription(scope, application);
  if (group === null) return null;
  const parent = scope.tables.components[position];
  if (parent === undefined) return throwInvariant(invariant("A recursive merged interface needs its actual captured position."));
  const sourceNode = source === null ? undefined : admittedTypeUse(scope, source);
  const written = writtenApplication(scope, unparenthesizedType(scope, sourceNode));
  if (scope.meter.refusal !== null) return null;
  let direct: readonly (Node | undefined)[] = [];
  if (written !== null && written.arguments.length !== 0) {
    if (!admit(scope, "edges")) return null;
    if (written.name === null ? nativeArguments.length === 1
      : bindsWrittenTypeTarget(scope, written.name, scope.checker.getTypeSymbol(target))) {
      const actual = sourceType(scope, { kind: "annotation", node: sourceNode });
      if (scope.meter.refusal !== null) return null;
      if (actual?.type === selectedType && actual.causes.length === 0) direct = written.arguments;
    }
    if (scope.meter.refusal !== null) return null;
  }
  let local = 0;
  const arguments_: RawTypeId[] = [];
  for (let index = 0; index < nativeArguments.length; index += 1) {
    if (!admit(scope, "facts") || !admit(scope, "edges")) return null;
    const selected = method === null ? nativeArguments[index] : method.slot;
    const slot = group.evidence.slots[index];
    if (selected === undefined || slot === undefined || selected.scope !== slot.scope)
      return throwInvariant(invariant("A recursive merged interface must retain each actual parameter slot."));
    const writtenIndex = selected.scope === "local" ? local++ : null;
    let authored: Node | null = null;
    const receiver = rest?.kind === "receiver" ? rest.slots.get(selected.parameter) : undefined;
    if (receiver?.argument === selected.argument && receiver.composition === undefined) authored = receiver.source;
    else if (writtenIndex !== null && writtenIndex < direct.length) {
      if (!admit(scope, "edges")) return null;
      const original = direct[writtenIndex];
      const actual = original === undefined ? undefined : sourceType(scope, { kind: "annotation", node: original });
      if (scope.meter.refusal !== null) return null;
      if (actual?.type === selected.argument && actual.causes.length === 0) authored = original ?? null;
    }
    let use: ComposedUnionUse | DeclaredArgumentsUse | MergedSlotUse | SelectedMethodTuple | null =
      method?.tuple ?? restArgumentForSlot(rest, selected);
    if (use === null && authored === null) {
      const group = selected.argument === selected.parameter ? slot.parameters : mergedArgumentGroup(scope, selected.argument);
      if (scope.meter.refusal !== null) return null;
      if (group !== null) use = { kind: "merged-slot", type: selected.argument, declarations: group };
    }
    const step: RawComponentStep = { kind: "argument-place", index };
    const operation = authored === null ? null : signatureAnnotationOperator(scope, authored, authored);
    if (scope.meter.refusal !== null) return null;
    const argument = authored === null || use !== null
      ? selectedOperand(scope, parent, selected.argument, step, false, use)
      : rawType(scope, () => withoutTypeCause(selected.argument), appendComponent(scope, parent, step), operation ?? authored);
    if (argument === null) return null;
    arguments_.push(argument);
  }
  return { kind: "merged-interface-dependency", group, arguments: arguments_, nativeArrayReadonly };
}

function authoredOperatorComponent(scope: CaptureScope, component: RawComponent | undefined, operator: RawNodeRef,
  source: OriginalTypeUse | null): boolean {
  if (component === undefined) return false;
  if (component.path === null) return sameSource(component.root, operator);
  if (source === null || !("module" in source) || !sameSource(source, operator)) return false;
  const ast = scope.checked.ast;
  let current = admittedTypeUse(scope, operator);
  let cursor = component;
  while (cursor.path?.step.kind === "argument-place" || cursor.path?.step.kind === "tuple-element" || cursor.path?.step.kind === "union-member" ||
    cursor.path?.step.kind === "intersection-member") {
    if (!admit(scope, "edges")) return false;
    const parent = ast.parent(current);
    const step = cursor.path.step;
    if (step.kind === "argument-place") {
      const argument = writtenApplication(scope, parent)?.arguments[step.index];
      if (argument === undefined || argument !== current) return false;
    } else if (step.kind === "tuple-element") {
      const element = ast.as.AsTupleTypeNode(parent)?.Elements?.Nodes?.[step.index];
      if (element === undefined || element !== current) return false;
    } else {
      const members = (step.kind === "union-member" ? ast.as.AsUnionTypeNode(parent) : ast.as.AsIntersectionTypeNode(parent))?.Types?.Nodes;
      if (members === undefined) return false;
      let matched = false;
      for (let index = 0; index < members.length; ++index) {
        if (!admit(scope, "edges")) return false;
        if (members[index] === current) { matched = true; break; }
      }
      if (!matched) return false;
    }
    const prefix = cursor.path.prefix;
    if (prefix === null) return parent === admittedTypeUse(scope, component.root);
    const previous = scope.tables.components[prefix];
    if (previous?.id !== prefix || previous.id >= cursor.id || !sameSource(previous.root, component.root)) return false;
    current = parent;
    cursor = previous;
  }
  if (cursor.path?.prefix !== null) return false;
  const step = cursor.path.step;
  if (step.kind !== "parameter" && step.kind !== "result") return false;
  if (cursor === component) return true;
  if (!admit(scope, "edges")) return false;
  const signature = scope.tables.signatures[step.signature];
  if (signature?.id !== step.signature || signature.target !== null || signature.composition !== null ||
    !sameSource(signature.owner, component.root)) return false;
  const reference = step.kind === "parameter" ? signature.parameters[step.index]?.declaration ?? null : signature.declaration;
  const declaration = reference === null ? undefined : admittedTypeUse(scope, reference);
  return current !== undefined && ast.typeNode(declaration) === current;
}

function lexicalTypeSource(scope: CaptureScope, node: Node): RawNodeRef | null {
  const source = referenceTo(scope, scope.program, node);
  if (scope.meter.refusal !== null) return null;
  if (source === null) return throwInvariant(invariant("A narrowed type needs its actual lexical source occurrence."));
  if (!scope.tables.lexicalTypeSources?.has(source)) {
    if (!admit(scope, "facts", scope.tables.lexicalTypeSources === null ? 2 : 1)) return null;
    (scope.tables.lexicalTypeSources ??= new Set()).add(source);
  }
  return source;
}

function lexicalSubstitution(scope: CaptureScope, substitution: Extract<TypeSubstitutionComponents, { kind: "constrained" }>,
  syntax: Node, position: RawComponentId): RawTypeForm | undefined | null {
  const ast = scope.checked.ast;
  if (ast.kindName(syntax) !== "KindTypeReference") return undefined;
  const reference = ast.as.AsTypeReferenceNode(syntax);
  const symbol = scope.checker.getTypeSymbol(substitution.base);
  if (reference === undefined || symbol === undefined || scope.checker.getSymbolAtLocation(reference.TypeName) !== symbol)
    return throwInvariant(invariant("A lexical substitution must retain the actual referenced type parameter."));
  for (let child = syntax; ; ) {
    if (!admit(scope, "edges")) return null;
    if (lexicalTypeSource(scope, child) === null) return null;
    const parent = ast.parent(child);
    if (parent === undefined) return undefined;
    const mapped = ast.as.AsMappedTypeNode(parent);
    if (mapped?.Type === child) {
      const captured = mappedSubstitution(scope, substitution, syntax, position, parent);
      if (captured !== undefined) return captured;
    }
    const conditional = ast.as.AsConditionalTypeNode(parent);
    if (conditional?.TrueType === child) {
      let check = conditional.CheckType;
      let extended = conditional.ExtendsType;
      while (check !== undefined && extended !== undefined) {
        if (!admit(scope, "edges", 2)) return null;
        const left = ast.as.AsTupleTypeNode(check)?.Elements?.Nodes;
        const right = ast.as.AsTupleTypeNode(extended)?.Elements?.Nodes;
        if (left?.length !== 1 || right?.length !== 1) break;
        check = left[0];
        extended = right[0];
      }
      const name = ast.as.AsTypeReferenceNode(check)?.TypeName;
      if (name !== undefined && extended !== undefined && scope.checker.getSymbolAtLocation(name) === symbol) {
        const operator = lexicalTypeSource(scope, parent);
        if (operator === null) return null;
        const base = authoredOperatorOperand(scope, check, substitution.base);
        if (base === null) return null;
        const constraint = authoredOperatorOperand(scope, extended, substitution.constraint);
        if (constraint === null) return null;
        return { kind: "substitution", operator, base, constraint, scope: { kind: "conditional" } };
      }
    }
    child = parent;
  }
}

function mappedSubstitution(scope: CaptureScope, substitution: { readonly base: Type; readonly constraint: Type },
  syntax: Node, position: RawComponentId, owner: Node): RawTypeForm | undefined | null {
  if (!admit(scope, "edges")) return null;
  const ast = scope.checked.ast;
  const baseSymbol = scope.checker.getTypeSymbol(substitution.base);
  const declarations = scope.checker.getSymbolDeclarations(baseSymbol);
  const declaration = declarations.length === 1 ? declarations[0] : undefined;
  if (declaration === undefined || ast.parent(declaration) !== owner) return undefined;
  const mapped = ast.as.AsMappedTypeNode(owner);
  const source = ast.as.AsTypeReferenceNode(syntax);
  if (baseSymbol === undefined || mapped?.TypeParameter !== declaration || mapped.Type === undefined || mapped.NameType !== undefined ||
    source === undefined || scope.checker.getSymbolAtLocation(source.TypeName) !== baseSymbol ||
    scope.checker.getDeclaredTypeOfSymbol(baseSymbol) !== substitution.base) return undefined;
  const component = scope.tables.components[position];
  if (component === undefined || component.id !== position)
    return throwInvariant(invariant("A lexical mapped substitution requires its actual operand component."));
  const operator = referenceTo(scope, scope.program, owner);
  if (scope.meter.refusal !== null) return null;
  const parameter = referenceTo(scope, scope.program, declaration);
  if (scope.meter.refusal !== null) return null;
  if (operator === null || parameter === null) return throwInvariant(invariant("A mapped key must retain its admitted binder and owner."));
  const base = rawType(scope, () => withoutTypeCause(substitution.base),
    appendComponent(scope, component, { kind: "projection-source" }), null);
  if (base === null) return null;
  const constraint = rawType(scope, () => withoutTypeCause(substitution.constraint),
    appendComponent(scope, component, { kind: "projection-constraint" }), null);
  return constraint === null ? null : { kind: "substitution", operator, base, constraint, scope: { kind: "mapped", parameter } };
}

function mappedProjection(scope: CaptureScope, type: Type, position: RawComponentId, syntax: Node,
  source: OriginalTypeUse | null): RawTypeForm | undefined | null {
  if (!admit(scope, "edges")) return null;
  const ast = scope.checked.ast;
  const declarations = scope.checker.getSymbolDeclarations(scope.checker.getTypeSymbol(type));
  if (declarations.length !== 1 || declarations[0] !== syntax) return undefined;
  const written = ast.as.AsMappedTypeNode(syntax);
  const parameter = written?.TypeParameter;
  const binder = ast.as.AsTypeParameterDeclaration(parameter);
  if (written === undefined || parameter === undefined || binder?.Constraint === undefined ||
    ast.parent(parameter) !== syntax || written.Type === undefined) return undefined;
  const actual = sourceType(scope, { kind: "annotation", node: syntax });
  if (scope.meter.refusal !== null) return null;
  if (actual?.type !== type || actual.causes.length !== 0) return undefined;
  const operator = referenceTo(scope, scope.program, syntax);
  if (scope.meter.refusal !== null) return null;
  const declaration = referenceTo(scope, scope.program, parameter);
  if (scope.meter.refusal !== null) return null;
  const qualified = operator !== null && authoredOperatorComponent(scope, scope.tables.components[position], operator, source);
  if (scope.meter.refusal !== null) return null;
  if (operator === null || declaration === null || !qualified)
    return throwInvariant(invariant("A mapped formula requires its actual admitted defining component and binder."));
  const domain = authoredOperatorOperand(scope, binder.Constraint, undefined);
  if (domain === null) return null;
  const remap = written.NameType === undefined ? null : authoredOperatorOperand(scope, written.NameType, undefined);
  if (written.NameType !== undefined && remap === null) return null;
  const value = authoredOperatorOperand(scope, written.Type, undefined);
  if (value === null) return null;
  const modification = (token: Node | undefined) => token === undefined ? "preserve"
    : ast.kindName(token) === "KindMinusToken" ? "remove" : "add";
  return { kind: "mapped-projection", operator, parameter: declaration, domain, remap, value,
    readonly: modification(written.ReadonlyToken), optional: modification(written.QuestionToken) };
}

function templateLiteral(scope: CaptureScope, position: RawComponentId, type: Type): RawTypeForm | null {
  const template = scope.shape.getTemplateLiteralComponents(type);
  if (template === undefined) return { kind: "scalar", scalar: "string" };
  if (!admit(scope, "edges")) return null;
  const parent = scope.tables.components[position];
  const head = template.texts[0];
  if (parent === undefined || head === undefined || template.types.length === 0)
    return throwInvariant(invariant("A native template literal requires its actual texts and placeholders."));
  if (!admit(scope, "edges", head.length) || !admit(scope, "facts")) return null;
  const spans: { readonly type: RawTypeId; readonly tail: string }[] = [];
  for (let index = 0; index < template.types.length; index += 1) {
    if (!admit(scope, "edges", 2) || !admit(scope, "facts")) return null;
    const operand = template.types[index];
    const tail = template.texts[index + 1];
    if (tail === undefined || operand === undefined)
      return throwInvariant(invariant("A native template literal requires every actual placeholder and text."));
    if (!admit(scope, "edges", tail.length)) return null;
    const type = rawType(scope, () => withoutTypeCause(operand),
      appendComponent(scope, parent, { kind: "template-span", index }), null);
    if (type === null) return null;
    spans.push({ type, tail });
  }
  return { kind: "template-literal", head, spans };
}

function sourceEnvironment(scope: CaptureScope, type: Type): RawTypeForm | null {
  if (!admit(scope, "edges")) return null;
  const existing = scope.tables.globalEnvironment;
  if (existing !== null) return existing;
  const members: RawMemberHeader[] = [];
  const admission = nativeCaptureAdmission(scope);
  const acquired = scope.shape.getObjectPropertyHeaders(type, admission);
  if (acquired.kind === "refused") return null;
  if (acquired.kind === "unavailable") return throwInvariant(invariant("The actual checked global object requires its complete member inventory."));
  for (let position = 0; position < acquired.value.length; position += 1) {
    if (!admit(scope, "facts")) return null;
    const selected = acquired.value.read(position, admission);
    if (selected.kind === "refused") return null;
    if (selected.kind === "unavailable") return throwInvariant(invariant("The actual global property retains its owning checker."));
    const header = selected.value;
    const declarations: RawNodeRef[] = [];
    const origins: RawMemberOrigin[] = [];
    if (header.intrinsicOrigin !== undefined) {
      if (!admit(scope, "facts")) return null;
      origins.push({ kind: "intrinsic", symbol: header.intrinsicOrigin, access: "read" });
      if (!header.readonly) {
        if (!admit(scope, "facts")) return null;
        origins.push({ kind: "intrinsic", symbol: header.intrinsicOrigin, access: "write" });
      }
    } else {
      const seen = new Set<Node>();
      for (let rootIndex = 0; rootIndex < header.rootSymbols.length; rootIndex += 1) {
        if (!admit(scope, "edges")) return null;
        const root = header.rootSymbols[rootIndex];
        if (root === undefined) return throwInvariant(invariant("A global property requires its actual root symbols."));
        const nodes = scope.checker.getSymbolDeclarations(root);
        for (let index = 0; index < nodes.length; index += 1) {
          if (!admit(scope, "edges")) return null;
          const node = nodes[index];
          if (node === undefined) return throwInvariant(invariant("A global declaration group must be dense."));
          if (seen.has(node)) continue;
          seen.add(node);
          const kind = scope.checked.ast.kindName(node);
          if (kind === "KindInterfaceDeclaration" || kind === "KindTypeAliasDeclaration") continue;
          const declaration = referenceTo(scope, scope.program, node);
          if (scope.meter.refusal !== null) return null;
          if (declaration === null)
            return throwInvariant(invariant("A global value declaration must retain its actual admitted source."));
          if (!admit(scope, "facts") || !admit(scope, "facts")) return null;
          declarations.push(declaration);
          origins.push({ kind: "declaration", declaration, access: "read" });
          if (!header.readonly) {
            if (!admit(scope, "facts")) return null;
            origins.push({ kind: "declaration", declaration, access: "write" });
          }
        }
      }
      if (declarations.length === 0) return throwInvariant(invariant("A global property requires its actual value origins."));
    }
    members.push({ key: { kind: "text", value: header.name }, name: header.name, origins,
      declarations, getters: [], setters: [], optional: header.optional, readonly: header.readonly, readKind: "property" });
  }
  const result: Extract<RawTypeForm, { readonly kind: "source-environment" }> = { kind: "source-environment", members };
  scope.tables.globalEnvironment = result;
  return result;
}

function captureParameter(scope: CaptureScope, declaration: Node): RawTypeForm | null {
  const parameter = referenceTo(scope, scope.program, declaration);
  if (scope.meter.refusal !== null) return null;
  if (parameter === null) return throwInvariant(invariant("A checked type parameter declaration must belong to the actual captured source domain."));
  const selected = scope.checked.ast.as.AsTypeParameterDeclaration(declaration);
  if (selected === undefined) return throwInvariant(invariant("A checked type parameter must retain its actual syntax payload."));
  const read = (node: Node | undefined): RawTypeId | null => {
    if (node === undefined) return null;
    const source = referenceTo(scope, scope.program, node);
    return source === null ? null : rawType(scope, () => sourceType(scope, { kind: "annotation", node }), component(scope, source, null), source);
  };
  const constraint = read(selected.Constraint);
  if (scope.meter.refusal !== null) return null;
  const defaultType = read(selected.DefaultType);
  if (scope.meter.refusal !== null) return null;
  return { kind: "parameter", parameter, constraint, default: defaultType };
}

function typeForm(scope: CaptureScope, type: Type, task: TypeCapture, originalUse: OriginalTypeUse | null,
  bindingUse: BindingUse | null, projection: ProjectedOperandUse | null, selection: PendingMappedMember | undefined,
  constrained: Extract<TypeSubstitutionComponents, { kind: "constrained" }> | undefined): RawTypeForm | null {
  const { position } = task;
  const shape = scope.shape;
  const syntax = originalUse === null ? undefined : admittedTypeUse(scope, originalUse);
  if (syntax !== undefined) {
    if (scope.checked.ast.kindName(syntax) === "KindThisKeyword") {
      const self = instanceReceiverSelf(scope, type, syntax);
      if (self !== null || scope.meter.refusal !== null) return self;
    }
    if (scope.checked.ast.kindName(syntax) === "KindMappedType") {
      const mapped = mappedProjection(scope, type, position, syntax, originalUse);
      if (mapped !== undefined) return mapped;
    }
    if (constrained !== undefined) {
      const substitution = lexicalSubstitution(scope, constrained, syntax, position);
      if (substitution !== undefined) return substitution;
    }
    if (scope.checked.ast.kindName(syntax) === "KindTypeOperator" && scope.checked.ast.operatorKindName(syntax) === "KindKeyOfKeyword") {
      if (!admit(scope, "edges")) return null;
      const open = shape.getKeyOfComponents(type);
      if (open !== undefined) {
        const ast = scope.checked.ast.as.AsTypeOperatorNode(syntax);
        const operator = referenceTo(scope, scope.program, syntax);
        if (scope.meter.refusal !== null) return null;
        const associated = operator !== null && authoredOperatorComponent(scope, scope.tables.components[position], operator, originalUse);
        if (scope.meter.refusal !== null) return null;
        if (open.indexFlags !== 0 || ast === undefined || operator === null || !associated)
          return throwInvariant(invariant("An open keyof requires its actual ordinary native key domain and authored operator."));
        const target = authoredOperatorOperand(scope, ast.Type, open.target);
        return target === null ? null : { kind: "keyof", operator, target };
      }
    }
  }
  if (syntax !== undefined && scope.checked.ast.kindName(syntax) === "KindConditionalType") {
    if (!admit(scope, "edges")) return null;
    const answer = shape.getConditionalComponents(type);
    if (answer !== undefined) {
      const parent = scope.tables.components[position];
      const ast = scope.checked.ast.as.AsConditionalTypeNode(syntax);
      const operator = referenceTo(scope, scope.program, syntax);
      if (scope.meter.refusal !== null) return null;
      const associated = operator !== null && authoredOperatorComponent(scope, parent, operator, originalUse);
      if (scope.meter.refusal !== null) return null;
      if (answer.declaration !== syntax || ast === undefined || operator === null || !associated)
        throw new TypeError("front: a direct conditional requires its actual operator");
      const inferParameters = conditionalBinders(scope, ast.ExtendsType, answer.inferParameters);
      if (inferParameters === null) return null;
      const check = authoredOperatorOperand(scope, ast.CheckType, answer.checkType);
      if (check === null) return null;
      const extended = authoredOperatorOperand(scope, ast.ExtendsType, answer.extendsType);
      if (extended === null) return null;
      const whenTrue = authoredOperatorOperand(scope, ast.TrueType, answer.trueBranch?.type);
      if (whenTrue === null) return null;
      const whenFalse = authoredOperatorOperand(scope, ast.FalseType, answer.falseBranch?.type);
      if (whenFalse === null) return null;
      return { kind: "conditional", operator, check, extends: extended, whenTrue: { kind: "ready", type: whenTrue },
        whenFalse: { kind: "ready", type: whenFalse }, distributive: answer.distributive,
        inferParameters, application: null };
    }
  }
  if (syntax !== undefined && scope.checked.ast.kindName(syntax) === "KindIndexedAccessType") {
    if (!admit(scope, "edges")) return null;
    const components = shape.getIndexedAccessComponents(type);
    if (components !== undefined) {
      const ast = scope.checked.ast.as.AsIndexedAccessTypeNode(syntax);
      const parent = scope.tables.components[position];
      const operator = referenceTo(scope, scope.program, syntax);
      if (scope.meter.refusal !== null) return null;
      const associated = operator !== null && authoredOperatorComponent(scope, parent, operator, originalUse);
      if (scope.meter.refusal !== null) return null;
      if (ast === undefined || ast.ObjectType === undefined || ast.IndexType === undefined || operator === null || !associated)
        return throwInvariant(invariant("An open indexed annotation requires its actual defining operator component."));
      const object = authoredOperatorOperand(scope, ast.ObjectType, components.objectType);
      if (object === null) return null;
      const index = authoredOperatorOperand(scope, ast.IndexType, components.indexType);
      if (index === null) return null;
      return { kind: "indexed-access", operator, object, index };
    }
  }
  const selected = scope.tables.components[position];
  if (syntax === undefined && (type.flags & TypeFlagsConditional) !== 0 && selected !== undefined) {
    const endpoint = selected.path?.step;
    if (endpoint?.kind === "projection-index") return projectedConditional(scope, type, selected, null);
    if (endpoint?.kind === "member") return projectedConditional(scope, type, selected, endpoint.declaration);
  }
  if (selected !== undefined && ((type.flags & TypeFlagsConditional) !== 0 || type.alias !== undefined)) {
    const alias = deferredAliasApplication(scope, type, selected, syntax);
    if (alias !== null || scope.meter.refusal !== null) return alias;
  }
  const binder = writtenForwardedOperand(scope, type, syntax, "binder");
  if (scope.meter.refusal !== null) return null;
  if (binder !== undefined && scope.checked.ast.kindName(binder) === "KindThisType") {
    if (!admit(scope, "edges")) return null;
    const owner = authoredSelfOwner(scope, type, binder);
    if (scope.meter.refusal !== null) return null;
    if (owner === undefined) throw new TypeError("front: a self type requires its actual authored method owner");
    const authored = sourceType(scope, { kind: "annotation", node: binder });
    if (scope.meter.refusal !== null) return null;
    if (authored?.type !== type || authored.causes.length !== 0)
      throw new TypeError("front: a self type requires its actual authored checker answer");
    const source = referenceTo(scope, scope.program, owner);
    if (scope.meter.refusal !== null) return null;
    if (source === null) return throwInvariant(invariant("A self type requires its actual captured nominal owner."));
    return { kind: "self", owner: source };
  }
  const symbol = scope.checker.getTypeSymbol(type);
  const declarations = symbol === undefined ? [] : scope.checker.getSymbolDeclarations(symbol);
  if (symbol !== undefined && declarations.length === 0 && shape.isGlobalScopeObject(type)) return sourceEnvironment(scope, type);
  let interfaceFragments = 0;
  let interfaceFragment: Node | undefined;
  let classDeclaration: Node | undefined;
  let classCount = 0;
  for (let index = 0; index < declarations.length; index += 1) {
    if (!admit(scope, "edges")) return null;
    const candidate = declarations[index];
    if (candidate === undefined) return throwInvariant(invariant("A type's declaration inventory cannot contain an absent row."));
    const kind = scope.checked.ast.kindName(candidate);
    if (kind === "KindInterfaceDeclaration") { interfaceFragments += 1; interfaceFragment = candidate; }
    if (kind === "KindClassDeclaration" || kind === "KindClassExpression") { classDeclaration = candidate; classCount += 1; }
    if (kind !== "KindTypeParameter") continue;
    if (declarations.length > 1 && originalUse !== null && syntax === undefined)
      return throwInvariant(invariant("An authored type occurrence must retain its actual numbered checker node."));
    const declaration = declarations.length === 1 ? candidate : symbol === undefined ? undefined : selectMergedParameter(scope, symbol, declarations, binder);
    if (scope.meter.refusal !== null) return null;
    if (declaration === undefined) {
      if (symbol !== undefined && originalUse === null && bindingUse === null && scope.tables.activeMergedArguments.size !== 0) {
        const slot = activeMergedSlot(scope, type, symbol);
        if (slot !== null || scope.meter.refusal !== null) return slot;
      }
      if (symbol !== undefined) {
        const byOwner = classifyMergedParameter(scope, symbol, declarations);
        if (scope.meter.refusal !== null) return null;
        if (byOwner?.size === 1 && byOwner.values().next().value === candidate) return captureParameter(scope, candidate);
      }
      throw new TypeError("front: a merged type parameter requires its actual selected declaration association");
    }
    return captureParameter(scope, declaration);
  }
  const literal = shape.getNumericLiteralTypeValue(type) !== undefined || shape.getStringLiteralTypeValue(type) !== undefined ||
    shape.getBooleanLiteralTypeValue(type) !== undefined;
  // The checker's `boolean` is a union of its two literal types and is boolean-like as a whole; any other union is not a scalar.
  if (!literal && !shape.isIntersection(type) && shape.isBooleanLike(type)) return { kind: "scalar", scalar: "boolean" };
  if (!literal && !shape.isUnion(type) && !shape.isIntersection(type)) {
    if (shape.isNumberLike(type)) return { kind: "scalar", scalar: "number" };
    if (shape.isStringLike(type)) return templateLiteral(scope, position, type);
    if (shape.isBigIntLike(type)) return { kind: "scalar", scalar: "bigint" };
    if (shape.isSymbolLike(type)) return { kind: "scalar", scalar: "symbol" };
    if (shape.isAny(type)) return { kind: "scalar", scalar: shape.isIntrinsicAliasMarker(type) ? "alias-marker" : "any" };
    if (shape.isUnknown(type)) return { kind: "scalar", scalar: "unknown" };
    if (shape.isNever(type)) return { kind: "scalar", scalar: "never" };
    if (shape.isNullish(type)) {
      const flags = shape.intrinsicNullishFlags(type);
      if (flags.null === flags.undefined) return throwInvariant(invariant("An atomic nullish checker type must identify exactly one actual source absence spelling."));
      return { kind: "scalar", scalar: flags.null ? "null" : "undefined" };
    }
    if (shape.isVoidLike(type)) return { kind: "scalar", scalar: "void" };
    if (shape.isNonPrimitive(type)) return { kind: "scalar", scalar: "object" };
  }
  if (shape.isUnion(type) || shape.isIntersection(type)) {
    const kind = shape.isUnion(type) ? "union" : "intersection";
    const parent = scope.tables.components[position];
    if (parent === undefined) return throwInvariant(invariant("A captured composite type requires its actual original component."));
    const spread = projection?.role === "spread-element-view" ? projection : null;
    if (spread !== null && (kind !== "union" || spread.type !== type || spread.occurrence !== parent.root || parent.path !== null
      || originalUse !== null || bindingUse !== null))
      return throwInvariant(invariant("A spread union view must retain its actual checked occurrence."));
    const actual = shape.getUnionOrIntersectionTypes(type);
    const rest = bindingUse?.kind === "applied-rest-tuple-union" ? bindingUse : null;
    if (rest !== null && (kind !== "union" || rest.position !== position || rest.proof.selected !== type
      || parent.path?.step.kind !== "parameter" || parent.path.prefix !== null || originalUse !== null || spread !== null))
      return throwInvariant(invariant("An applied rest union must retain its actual selected formal component."));
    let written = bindingUse?.kind === "authored-formal-arms" ? bindingUse : null;
    const syntaxKind = scope.checked.ast.kindName(syntax);
    if (bindingUse === null && syntaxKind === "KindTypeReference" && syntax !== undefined && kind === "union") {
      written = authoredCompoundArms(scope, type, syntax, "direct", () => actual);
      if (scope.meter.refusal !== null) return null;
    } else if (bindingUse === null && (syntaxKind === "KindUnionType" || syntaxKind === "KindIntersectionType") && syntax !== undefined) {
      if (!admit(scope, "edges")) return null;
      const source = sourceType(scope, { kind: "annotation", node: syntax });
      if (scope.meter.refusal !== null) return null;
      if (source?.type === type && source.causes.length === 0) written = authoredCompoundArms(scope, type, syntax, "direct", () => actual);
      if (scope.meter.refusal !== null) return null;
    }
    const members: RawTypeId[] = [];
    for (let index = 0; index < actual.length; index += 1) {
      if (!admit(scope, "edges")) return null;
      const member = actual[index];
      if (member === undefined) return throwInvariant(invariant("A checked composite type cannot contain a missing member."));
      const position = appendComponent(scope, parent, { kind: kind === "union" ? "union-member" : "intersection-member", index });
      if (position === null) return null;
      const composed = bindingUse?.kind === "composed-union" ? bindingUse : null;
      const association = bindingUse?.kind === "callback" && bindingUse.type === member ? bindingUse
        : composed?.reference === member ? composed.argument
          : bindingUse?.kind === "class-slot" && bindingUse.type === member ? bindingUse : null;
      const origin = bindingUse?.kind === "union-arm" && bindingUse.type === member ? bindingUse.source
        : written?.sources.get(member) ?? (composed?.bare === member ? composed.source : null);
      const source = origin !== null && "Kind" in origin ? origin : null;
      const operator = source === null ? null : signatureAnnotationOperator(scope, source, source);
      if (scope.meter.refusal !== null) return null;
      let use: TypeBindingUse | null = origin !== null && !("Kind" in origin) ? origin : association;
      if (rest !== null) {
        if (!admit(scope, "edges")) return null;
        if (rest.proof.arms[index]?.selected !== member)
          return throwInvariant(invariant("An applied rest union must retain the selected tuple at its actual original arm."));
        if (!admit(scope, "facts")) return null;
        use = { kind: "projected-operand", role: "rest-union-member", type: member, parent, ordinal: index };
      }
      if (spread !== null && shape.isTuple(member)) {
        if (!spread.tuples.has(member))
          throw new TypeError("front: a spread union tuple member requires its actual effective argument at this authored spread");
        if (!admit(scope, "facts")) return null;
        use = { kind: "projected-operand", role: "spread-union-member", type: member, parent, ordinal: index };
      }
      const captured = rawType(scope, () => withoutTypeCause(member), position, operator ?? source, use);
      if (captured === null) return null;
      members.push(captured);
    }
    return { kind, members };
  }
  if (shape.isTuple(type)) return captureTuple(scope, type, position, originalUse,
    bindingUse?.kind === "tuple-projection" || bindingUse?.kind === "contextual-tuple" || bindingUse?.kind === "literal-tuple"
      || bindingUse?.kind === "binding-pattern-tuple" ? bindingUse : null,
    bindingUse?.kind === "selected-method-result" && bindingUse.carrier === "direct-tuple" ? bindingUse.tuple : projection, task.contextual);
  const preparing = bindingUse?.kind === "interface-description";
  const method = bindingUse?.kind === "selected-method-result" && bindingUse.carrier === "array" ? bindingUse : null;
  if (method !== null && (type !== method.type || originalUse !== null))
    return throwInvariant(invariant("A projected method result needs its prepared native array and no authored use at the projected position."));
  type DeclaredType = Extract<RawTypeForm, { readonly kind: "declared" }>;
  let classFacet: DeclaredType["facet"] | null = null;
  let classTarget: Type | null = null;
  let classSlots: Map<Type, ClassSlotUse> | null = null;
  let nominalClass: DeclaredType | null = null;
  if (!preparing && symbol !== undefined && classCount === 1 && classDeclaration !== undefined) {
    if (!admit(scope, "edges")) return null;
    const target = shape.isTypeReference(type) ? shape.getTypeReferenceTarget(type) : undefined;
    if (target !== undefined && target === scope.checker.getDeclaredTypeOfSymbol(symbol)) {
      classFacet = "instance";
      classTarget = target;
    } else if (scope.checker.getTypeOfSymbol(symbol) === type) {
      classFacet = "value";
      classTarget = type;
    }
  }
  const declaration = classFacet !== null ? classDeclaration : classCount === 0 && interfaceFragments === 1 ? interfaceFragment : undefined;
  if (!preparing && symbol !== undefined && declaration !== undefined) {
    const native = classFacet !== null || declarations.length === 1 ? undefined
      : nativeInterfaceDeclarations(scope, shape.getTypeReferenceTarget(type) ?? type);
    if (native === null) return null;
    if (native !== undefined && (native.length !== 1 || native[0] !== interfaceFragment))
      return throwInvariant(invariant("A native instance must retain its actual interface facet declaration."));
    if (classFacet !== null || declarations.length === 1 || native !== undefined) {
      const source = referenceTo(scope, scope.program, declaration);
      if (scope.meter.refusal !== null) return null;
      if (source === null) return throwInvariant(invariant("A declared type requires its actual admitted declaration."));
      const parameters: RawNodeRef[] = [];
      const formalNodes = classFacet === "value" ? [] : scope.checked.ast.typeParameters(declaration);
      for (const parameter of formalNodes) {
        if (!admit(scope, "edges")) return null;
        if (parameter === undefined) return throwInvariant(invariant("A declared type's actual parameter inventory must be dense."));
        const reference = referenceTo(scope, scope.program, parameter);
        if (scope.meter.refusal !== null) return null;
        if (reference === null) return throwInvariant(invariant("A type parameter must retain its actual admitted declaration."));
        parameters.push(reference);
      }
      const application = method?.array ??
        (classFacet === null && parameters.length !== 0 ? nativeInterfaceApplication(scope, type) : null);
      if (scope.meter.refusal !== null) return null;
      if (application !== null) {
        const owned = scope.tables.interfaceCapture.declarations?.get(application.target);
        if (owned?.length !== 1 || owned[0] !== declaration)
          return throwInvariant(invariant("A native instance must retain its actual interface facet declaration."));
      }
      const infos = application !== null ? application.arguments
        : parameters.length === 0 ? [] : shape.getTypeReferenceArgumentInfos(type);
      if (infos === undefined) return throwInvariant(invariant("A selected generic instance requires its actual checked argument associations."));
      const qualified = bindingUse?.kind === "declared-arguments" ? bindingUse
        : bindingUse === null && originalUse !== null && infos.length !== 0 && syntax !== undefined
          ? authoredArgumentSources(scope, syntax, symbol, infos, () => {
            if (!("Kind" in originalUse)) return true;
            if (!admit(scope, "edges")) return false;
            const actual = sourceType(scope, { kind: "annotation", node: syntax });
            return actual?.type === type && actual.causes.length === 0;
          }, true) : null;
      if (scope.meter.refusal !== null) return null;
      const parent = scope.tables.components[position];
      if (parent === undefined) return throwInvariant(invariant("A declared type requires its actual captured component."));
      let rest: DeclaredRestUse | null = null;
      if (bindingUse?.kind === "declared-rest" && bindingUse.type === type && type.alias === undefined) {
        if (!admit(scope, "edges")) return null;
        if ((application === null ? shape.getTypeReferenceTarget(type) : application.target) === bindingUse.nativeTarget) rest = bindingUse;
      }
      const readonly = application?.nativeArrayReadonly ?? null;
      if (scope.registeredPointerTypes && classFacet === null && method === null && readonly === null) {
        if (!admit(scope, "edges")) return null;
        const marker = scope.checked.sourceFacts.getFact(symbol, sourceMarkerFactKey);
        if (marker?.kind === "type-marker" && marker.marker === "pointer") {
          const slot = infos[0];
          const parameter = parameters[0];
          if (slot === undefined || infos.length !== 1 || parameter === undefined || parameters.length !== 1 || slot.scope !== "local")
            return throwInvariant(invariant("A selected typed pointer needs its actual sole pointee slot."));
          const argument = qualified?.slots.get(slot.parameter);
          const origin = argument?.argument === slot.argument ? argument.selected : null;
          const pointee = rawType(scope, () => withoutTypeCause(slot.argument), appendComponent(scope, parent, { kind: "argument-place", index: 0 }),
            origin !== null && "Kind" in origin ? origin : null, origin !== null && !("Kind" in origin) ? origin : null,
            null, false, argument?.primitive);
          return pointee === null ? null : { kind: "pointer", declaration: source, parameter, pointee, mutability: "readwrite" };
        }
      }
      const marked = scope.closedCheckerExtensions && scope.registeredFixedArrayTypes && hasFixedArrayMarker(scope, declaration, symbol, syntax);
      if (scope.meter.refusal !== null) return null;
      const fixedSyntax = marked && syntax !== undefined ? writtenApplication(scope, unparenthesizedType(scope, syntax)) : null;
      const fixedAnswer = fixedSyntax?.name != null && fixedSyntax.arguments.length === 2 && infos.length === 2
        && bindsWrittenTypeTarget(scope, fixedSyntax.name, symbol) ? sourceType(scope, { kind: "annotation", node: syntax }) : undefined;
      const fixedArguments = fixedAnswer?.type === type && fixedAnswer.causes.length === 0 ? fixedSyntax?.arguments : undefined;
      if (scope.meter.refusal !== null) return null;
      const nativeElement = readonly !== null && scope.sourcePrimitiveFacts && bindingUse === null
        ? authoredNativeArrayElement(scope, syntax, type, symbol, infos) : null;
      if (scope.meter.refusal !== null) return null;
      const arguments_: RawTypeArgument[] = [];
      let local = 0;
      for (let index = 0; index < infos.length; index += 1) {
        if (!admit(scope, "edges")) return null;
        const info = method === null ? infos[index] : method.slot;
        const parameter = parameters[index];
        if (info === undefined || parameter === undefined) return throwInvariant(invariant("A declared instance's arguments must match its actual ordered parameters."));
        const ordinal = info.scope === "local" ? local++ : null;
        const capturedUse = qualified?.slots.get(info.parameter);
        const receiverSlot = bindingUse?.kind === "receiver" && bindingUse.type === type && bindingUse.target === symbol
          ? bindingUse.slots.get(info.parameter) : undefined;
        const restArgument = restArgumentForSlot(rest, info);
        const fixedArgument = fixedArguments?.[index];
        const actual = fixedArgument === undefined ? undefined : sourceType(scope, { kind: "annotation", node: fixedArgument });
        if (scope.meter.refusal !== null) return null;
        const sourceUse = capturedUse !== undefined && capturedUse.argument === info.argument ? capturedUse
          : fixedArgument !== undefined && actual?.type === info.argument && actual.causes.length === 0
            ? { authored: fixedArgument, selected: fixedArgument }
          : receiverSlot !== undefined && info.argument === receiverSlot.argument
            ? { authored: receiverSlot.source, selected: receiverSlot.source }
            : restArgument !== null && rest !== null ? { authored: rest.element, selected: null }
            : index === 0 && nativeElement !== null ? nativeElement
            : originalUse !== null && ordinal !== null && shape.isTuple(info.argument)
              ? authoredTupleArgument(scope, type, originalUse, info.argument, ordinal) : null;
        if (scope.meter.refusal !== null) return null;
        const explicitTypeNode = sourceUse === null ? null : referenceTo(scope, scope.program, sourceUse.authored);
        if (scope.meter.refusal !== null) return null;
        if (sourceUse !== null && explicitTypeNode === null)
          return throwInvariant(invariant("A declared argument must retain its actual authored type occurrence."));
        const position = appendComponent(scope, parent, { kind: "argument-place", index });
        if (position === null) return null;
        const selected = sourceUse?.selected;
        const operand = selected != null && "Kind" in selected ? signatureAnnotationOperator(scope, selected, selected) : null;
        if (scope.meter.refusal !== null) return null;
        const tupleArgument: ProjectedOperandUse | null = selected === undefined && originalUse === null && task.bindingUse === null
          && parent.path?.step.kind === "result" && shape.isTuple(info.argument)
          ? { kind: "projected-operand", type: info.argument, role: "declared-tuple-argument" } : null;
        let classSlot: ClassSlotUse | null = null;
        if (classFacet === "instance" && classTarget === type && info.scope === "local" && info.parameter === info.argument && selected === undefined) {
          if (!admit(scope, "edges")) return null;
          const binder = scope.checker.getTypeSymbol(info.parameter);
          if (binder !== undefined && scope.checker.getSymbolDeclarations(binder).length > 1) {
            const formal = admittedTypeUse(scope, parameter);
            if (formal === undefined || scope.checked.ast.parent(formal) !== declaration
              || scope.checker.getSymbolAtLocation(scope.checked.ast.name(formal)) !== binder || classSlots?.has(info.parameter) === true)
              return throwInvariant(invariant("A neutral class slot requires its own declared parameter and actual native binder."));
            if (!admit(scope, "facts", classSlots === null ? 3 : 2)) return null;
            classSlot = { kind: "class-slot", type: info.parameter, parameter: formal };
            (classSlots ??= new Map()).set(info.parameter, classSlot);
          }
        }
        const argument = rawType(scope, () => withoutTypeCause(info.argument,
          actual?.type === info.argument && actual.causes.length === 0 ? fixedArgument : undefined), position,
          operand ?? (selected != null && "Kind" in selected ? selected : null),
          selected != null && !("Kind" in selected) ? selected : method?.tuple ?? restArgument ?? tupleArgument ?? classSlot,
          null, false, capturedUse !== undefined && capturedUse === sourceUse ? capturedUse.primitive : undefined);
        if (argument === null) return null;
        arguments_.push({ parameter, declaration: null, argument: available(argument), explicitTypeNode, defaultTypeNode: null, scope: info.scope });
      }
      if (arguments_.length !== parameters.length) return throwInvariant(invariant("Every selected type parameter requires its actual checked argument."));
      let extent: DeclaredType["extent"] = notProvided();
      if (marked && arguments_.length === 2 && arguments_[0]?.scope === "local" && arguments_[1]?.scope === "local") {
        if (!admit(scope, "facts")) return null;
        extent = arguments_[1].argument;
      } else if (scope.closedCheckerExtensions && !marked) {
        if (snapshotDeclaration(scope.program, source)) extent = available(null);
        else {
          const provider = providerDeclaration(scope, declaration, source);
          if (provider === null) return null;
          if (provider !== undefined) extent = available(null);
        }
      }
      if (scope.meter.refusal !== null) return null;
      const selectedForm: DeclaredType = { kind: "declared", declaration: source, facet: classFacet ?? "instance",
        parameters, arguments: arguments_, inventory: null, extent, nativeArrayReadonly: readonly };
      if (classFacet === null) return selectedForm;
      if (classTarget === null) return throwInvariant(invariant("A class facet must retain its actual native description target."));
      const template = classDescriptionTemplate(scope, classTarget, type, task.id, source, classFacet);
      if (template === null) return null;
      if (template !== task.id) return selectedForm;
      nominalClass = selectedForm;
    }
  }
  const merged = interfaceFragments > 1 && classCount === 0 ? symbol : undefined;
  if (preparing && (interfaceFragments === 0 || classCount !== 0 || bindingUse.target !== type))
    return throwInvariant(invariant("An interface description requires its actual neutral target."));
  if (merged !== undefined && !preparing) {
    const application = method?.array ?? nativeInterfaceApplication(scope, type);
    if (application === null) return null;
    const alias = type.alias?.symbol;
    const qualified = (bindingUse?.kind === "declared-rest" && alias === undefined ||
      bindingUse?.kind === "receiver" && bindingUse.target === merged && (alias === undefined || bindingUse.forwardedAlias === alias)) &&
      bindingUse.type === type && bindingUse.nativeTarget === application.target ? bindingUse : null;
    return mergedInterfaceDependency(scope, position, application, qualified, originalUse, type, method);
  }
  if (scope.meter.refusal !== null) return null;
  const expandMerged = preparing ? merged : undefined;
  if (!admit(scope, "edges")) return null;
  const structured = shape.getStructuredInventory(type, nativeCaptureAdmission(scope));
  if (structured.kind === "refused") return null;
  if (structured.kind === "unavailable") return throwInvariant(invariant("A checked type retains its actual owning structured inventory."));
  const { signatures, callSignatureCount, indexes: selectedIndexes, properties } = structured.value;
  const hasInventory = signatures.length !== 0 || selectedIndexes.length !== 0;
  const original = !hasInventory && declarations.length === 1 ? declarations[0] : undefined;
  const syntaxKind = original === undefined ? null : scope.checked.ast.kindName(original);
  let authoredObject = syntaxKind === "KindObjectLiteralExpression" || syntaxKind === "KindTypeLiteral";
  if (!hasInventory && !properties.mayHaveRows && !authoredObject && syntax !== undefined
    && scope.checked.ast.kindName(syntax) === "KindTypeLiteral") {
    if (!admit(scope, "edges")) return null;
    const written = scope.checked.ast.as.AsTypeLiteralNode(syntax);
    if (written?.Members?.Nodes.length === 0) {
      const checked = sourceType(scope, { kind: "annotation", node: syntax });
      if (scope.meter.refusal !== null) return null;
      authoredObject = checked?.type === type && checked.causes.length === 0;
    }
  }
  if (hasInventory || properties.mayHaveRows || authoredObject || preparing || nominalClass !== null) {
    if (!admit(scope, "facts")) return null;
    if (expandMerged !== undefined) scope.tables.pending.push({ kind: "merged-inventory-scope", symbol: expandMerged, type, enter: false });
    const inventory = rawMemberTableId(scope.tables.nextMember++);
    const root = scope.tables.components[position]?.root;
    if (root === undefined) return throwInvariant(invariant("A callable type has no captured component root."));
    const captureSignatures = (first: number, end: number, kind: "call" | "construct"): RawSignatureId[] | null => {
      const captured: RawSignatureId[] = [];
      for (let index = first; index < end; index += 1) {
        if (!admit(scope, "edges")) return null;
        const signature = signatures[index];
        if (signature === undefined) return throwInvariant(invariant("A callable inventory contains an absent signature."));
        const callee = bindingUse?.kind === "method-callee" ? bindingUse : null;
        const result = callee?.result.selection.application.signature === signature ? callee.result : null;
        const callable = callee === null
          ? bindingUse?.kind === "member" || bindingUse?.kind === "callback" || bindingUse?.kind === "result-member" ? bindingUse : null
          : callee.member;
        const id = rawSignature(scope, signature, root, kind, callable, result);
        if (id === null) return null;
        captured.push(id);
      }
      return captured;
    };
    const callSignatures = captureSignatures(0, callSignatureCount, "call");
    if (callSignatures === null) return null;
    const constructSignatures = captureSignatures(callSignatureCount, signatures.length, "construct");
    if (constructSignatures === null) return null;
    const indexes: RawIndexSignature[] = [];
    const parent = scope.tables.components[position];
    if (parent === undefined) return throwInvariant(invariant("An index inventory requires its actual captured type component."));
    const receiver = bindingUse?.kind === "receiver" && bindingUse.type === type ? bindingUse : null;
    const tupleSlot = receiver === null ? undefined : onlyReceiverSlot(receiver);
    let originalIndexes: OriginalIndexInventory | null | undefined;
    for (let index = 0; index < selectedIndexes.length; index += 1) {
      if (!admit(scope, "facts") || !admit(scope, "edges")) return null;
      const selected = selectedIndexes[index];
      if (selected === undefined || selected.keyType === undefined || selected.valueType === undefined)
        return throwInvariant(invariant("A checked index inventory must retain its actual key and value types."));
      const mapped = declarations.length === 1 ? declarations[0] : undefined;
      const declaration = selected.declaration ?? (mapped !== undefined && scope.checked.ast.kindName(mapped) === "KindMappedType" ? mapped : undefined);
      if (declaration === undefined) throw new TypeError("front: a selected index without its actual declared or mapped source origin is not implemented");
      const origin = referenceTo(scope, scope.program, declaration);
      if (scope.meter.refusal !== null) return null;
      if (origin === null) return throwInvariant(invariant("A selected index origin must belong to the actual captured source domain."));
      const key = rawTypeId(scope.tables.nextType);
      const capturedKey = rawType(scope, () => withoutTypeCause(selected.keyType),
        appendComponent(scope, parent, { kind: "index-key", origin, key }), null);
      if (capturedKey === null) return null;
      if (capturedKey !== key) return throwInvariant(invariant("An index selector must retain its actual captured row key."));
      let source: Node | undefined;
      if (selected.declaration === declaration && scope.checked.ast.kindName(declaration) === "KindIndexSignature" &&
        (selected.components.length === 0 || selected.components.length === 1 && selected.components[0] === declaration)) {
        if (!admit(scope, "edges")) return null;
        const written = scope.checked.ast.typeNode(declaration);
        const actual = written === undefined ? undefined : sourceType(scope, { kind: "annotation", node: written });
        if (scope.meter.refusal !== null) return null;
        if (actual?.type === selected.valueType && actual.causes.length === 0) source = written;
      }
      if (source === undefined && receiver !== null && tupleSlot?.declaration === null && selected.valueType === tupleSlot.argument) {
        if (originalIndexes === undefined) {
          if (!admit(scope, "edges")) return null;
          originalIndexes = shape.getTypeReferenceTarget(type) === receiver.nativeTarget
            ? { rows: shape.getIndexInfos(receiver.nativeTarget), origins: null } : null;
        }
        if (originalIndexes !== null) source = directIndexValueSource(scope, receiver, tupleSlot, selected, originalIndexes);
        if (scope.meter.refusal !== null) return null;
      }
      const selectedArgument = source === undefined ? selectedMergedIndexArgument(scope, type, selected) : null;
      if (scope.meter.refusal !== null) return null;
      const value = rawType(scope, () => withoutTypeCause(selected.valueType),
        appendComponent(scope, parent, { kind: "index-value", origin, key }), source ?? selectedArgument?.source ?? null, selectedArgument?.slot ?? null);
      if (value === null) return null;
      indexes.push({ origin, key, value, readonly: selected.readonly });
    }
    const members = capturedMembers(scope, type, properties, syntaxKind === "KindObjectLiteralExpression" ? original : undefined,
      task, bindingUse?.kind === "receiver" ? bindingUse : null, classSlots, selection);
    if (members === null) return null;
    if (!hasInventory && !authoredObject && members.length === 0 && !preparing && nominalClass === null)
      throw new TypeError(`front: the captured form of the checker type ${scope.checker.typeToString(type)} is not implemented`);
    scope.tables.members[inventory] = { id: inventory, component: position, members, indexes, elementBinders: available([]),
      calls: callSignatures, constructs: constructSignatures };
    if (expandMerged !== undefined) scope.tables.pending.push({ kind: "merged-inventory-scope", symbol: expandMerged, type, enter: true });
    return nominalClass === null ? { kind: "structure", inventory } : { ...nominalClass, inventory };
  }
  throw new TypeError(`front: the captured form of the checker type ${scope.checker.typeToString(type)} is not implemented`);
}

type CheckedMember = Extract<ResolvedSourcePropertyAccessInfo, { readonly kind: "member" }>;
type CheckedMemberAccess = CheckedMember | ResolvedSourceElementAccessInfo;

function declaredReceiverSource(scope: CaptureScope, receiver: CheckedMemberAccess["receiver"]): Node | DeclaredArgumentsUse | null {
  if (scope.checked.ast.kindName(receiver.expression) !== "KindIdentifier" || !scope.shape.isTypeReference(receiver.type)
    || !admit(scope, "edges")) return null;
  const source = declaredTypeRead(scope, receiver.type, receiver.valueDeclaration);
  return source === null || "Kind" in source || source.kind === "declared-arguments" ? source : null;
}

function indexedElementSource(scope: CaptureScope, source: Node | DeclaredArgumentsUse, info: ResolvedSourceElementAccessInfo, declaration: Node): DeclaredArgumentUse | null {
  if (!admit(scope, "edges")) return null;
  const { ast } = scope.checked;
  const target = scope.shape.getTypeReferenceTarget(info.receiver.type);
  const owner = ast.parent(declaration);
  const indexed = ast.typeNode(declaration);
  if (target === undefined || owner === undefined || indexed === undefined || scope.meter.refusal !== null) return null;
  const symbol = scope.checker.getTypeSymbol(target);
  if (symbol === undefined || scope.checker.getSymbolAtLocation(ast.name(owner)) !== symbol || !admit(scope, "edges")) return null;
  const arguments_ = scope.shape.getTypeReferenceArgumentInfos(info.receiver.type);
  const slot = arguments_?.[0];
  if (slot?.scope !== "local" || arguments_ === undefined) return null;
  const binder = sourceType(scope, { kind: "annotation", node: indexed });
  if (binder?.type !== slot.parameter || binder.causes.length !== 0) return null;
  if (!("Kind" in source)) {
    if (info.nativeArray?.element !== slot.argument || !admit(scope, "edges")) return null;
    const element = source.slots.get(slot.parameter);
    return element?.argument === slot.argument ? element : null;
  }
  if (info.nativeArray !== null) return info.nativeArray.element === slot.argument
    ? authoredNativeArrayElement(scope, source, info.receiver.type, symbol, arguments_) : null;
  if (!scope.registeredFixedArrayTypes || arguments_.length !== 2 || !hasFixedArrayMarker(scope, owner, symbol, source)) return null;
  const written = writtenApplication(scope, unparenthesizedType(scope, source));
  const element = written?.arguments[0];
  if (written?.name == null || written.arguments.length !== 2 || element === undefined || !bindsWrittenTypeTarget(scope, written.name, symbol)) return null;
  const checked = sourceType(scope, { kind: "annotation", node: element });
  return checked?.type === slot.argument && checked.causes.length === 0 && admit(scope, "facts")
    ? { authored: element, selected: element, argument: slot.argument } : null;
}

type SelectedIndexTarget = { readonly kind: "declaration"; readonly declaration: Node } | { readonly kind: "tuple"; readonly index: number };

function capturedIndexUse(scope: CaptureScope, occurrence: RawNodeRef, info: ResolvedSourceElementAccessInfo,
  target: SelectedIndexTarget,
  viewRead: { readonly position: RawComponentId; readonly answer: ResolvedSourceTypeInfo } | null):
  Extract<RawMemberUse, { readonly kind: "property" }> | null {
  if (target.kind === "declaration" && !admit(scope, "edges")) return null;
  const selected = target.kind === "declaration" ? referenceTo(scope, scope.program, target.declaration) : null;
  if (scope.meter.refusal !== null) return null;
  if (!admit(scope, "edges")) return null;
  const receiver = referenceTo(scope, scope.program, info.receiver.expression);
  if (scope.meter.refusal !== null) return null;
  if (!admit(scope, "edges")) return null;
  const key = referenceTo(scope, scope.program, info.argument.expression);
  if (scope.meter.refusal !== null) return null;
  if ((target.kind === "declaration" && selected === null) || receiver === null || key === null)
    return throwInvariant(invariant("An indexed access must name its actual checked declaration and operand occurrences."));

  const receiverComponent = component(scope, receiver, null);
  if (receiverComponent === null) return null;
  const source = target.kind === "tuple" || scope.sourcePrimitiveFacts || scope.registeredFixedArrayTypes
    ? declaredReceiverSource(scope, info.receiver) : null;
  if (scope.meter.refusal !== null) return null;
  const receiverType = rawType(scope, () => withoutTypeCause(info.receiver.type), receiverComponent,
    source !== null && "Kind" in source ? source : null, source !== null && !("Kind" in source) ? source : null);
  if (receiverType === null) return null;
  const keyComponent = component(scope, key, null);
  if (keyComponent === null) return null;
  const keyKind = scope.checked.ast.kindName(info.argument.expression);
  if (rawType(scope, () => withoutTypeCause(info.argument.type), keyComponent, null, null,
    keyKind === "KindNumericLiteral" || keyKind === "KindBigIntLiteral" ? info.argument.expression : null) === null) return null;

  const readComponent = info.sourceReadType === undefined ? null : viewRead?.position ?? component(scope, occurrence, null);
  if (scope.meter.refusal !== null) return null;
  const element = source === null || target.kind === "tuple" ? null : indexedElementSource(scope, source, info, target.declaration);
  if (scope.meter.refusal !== null) return null;
  const read = info.sourceReadType === undefined ? null
    : rawType(scope, () => viewRead?.answer ?? withoutTypeCause(info.sourceReadType), readComponent,
      element !== null && element.argument === info.sourceReadType ? element.authored : null);
  if (scope.meter.refusal !== null) return null;
  const writeType = info.sourceWriteType;
  const writeComponent = writeType === undefined ? null : component(scope, occurrence, null);
  if (scope.meter.refusal !== null) return null;
  const write = writeType === undefined ? null
    : rawType(scope, () => info.writeFailure === undefined ? withoutTypeCause(writeType)
      : { type: writeType, causes: [info.writeFailure] }, writeComponent,
        info.writeFailure === undefined && element !== null && element.argument === writeType ? element.authored : null);
  if (scope.meter.refusal !== null || !admit(scope, "facts") || !admit(scope, "edges")) return null;

  const declarations = selected === null ? [] : [selected];
  return { kind: "property", occurrence, receiver, receiverComponent, receiverType, key, access: info.accessMode,
    callCallee: info.callCallee, optionalChain: info.optionalChain, selectedDeclaration: selected,
    selectedDeclarations: declarations, nativeExtent: null, staticFamilyQualifier: null, readDeclarations: read === null ? [] : declarations,
    writeDeclarations: write === null ? [] : declarations, read, write,
    arms: [{ kind: "index", receiver: receiverComponent,
      selection: target.kind === "tuple" ? { kind: "tuple-element", index: target.index, declarations }
        : { kind: info.nativeArray === null ? "index-signature" : "array-element", declarations },
      key: keyComponent, read: readComponent, write: writeComponent, readonly: !info.writable }] };
}

function selectedMemberOf(scope: CaptureScope, node: Node, occurrence: RawNodeRef, read: ResolvedSourceTypeInfo): CheckedMember | "checker-error" | null {
  if (!admit(scope, "facts")) return null;
  const selector = scope.fieldSelectors?.get(occurrence.node);
  const acquired = scope.checker.acquireResolvedPropertyAccess(node, nativeCaptureAdmission(scope));
  if (acquired.kind === "refused") {
    if (acquired.stop !== scope.meter.refusal)
      return throwInvariant(invariant("A selected member acquisition must retain its actual first refusal."));
    return null;
  }
  if (acquired.kind === "unavailable") {
    if (read.causes.length !== 0) return "checker-error";
    if (selector !== undefined) return unavailableLayoutSelector(scope, selector);
  }
  if (acquired.kind !== "complete" || acquired.value.kind !== "member" || acquired.value.expression !== node)
    throw new TypeError("front: a property access requires its actual selected member answer");
  return acquired.value;
}

function standardNumberConstant(scope: CaptureScope, info: CheckedMember, member: Node, selected: RawNodeRef, key: RawMemberKey):
  Extract<RawMemberUse, { readonly kind: "number-constant" }>["constant"] | null {
  if (key.kind !== "text") return null;
  const name = key.value;
  if (name !== "NaN" && name !== "NEGATIVE_INFINITY" && name !== "POSITIVE_INFINITY" && name !== "MAX_VALUE" && name !== "MIN_VALUE") return null;
  if (info.accessMode !== "read" || info.callCallee || info.optionalChain || info.selectedDeclaration !== member
    || info.selectedReadDeclaration !== member || info.sourceReadType === undefined || !admit(scope, "edges", 4)
    || OpenedProgram.file(scope.program, selected.module)?.bundledLibrary !== true || !scope.shape.isNumberLike(info.sourceReadType)) return null;
  const { ast } = scope.checked;
  const receiver = info.receiver.expression;
  if (ast.kindName(receiver) !== "KindIdentifier" || ast.kindName(member) !== "KindPropertySignature") return null;
  const owner = ast.parent(member);
  if (owner === undefined || ast.kindName(owner) !== "KindInterfaceDeclaration" || !admit(scope, "edges", 4)) return null;
  const qualifier = scope.checker.getSymbolAtLocation(receiver);
  const ownerName = ast.name(owner);
  const constructor = ownerName === undefined ? undefined : scope.checker.getSymbolAtLocation(ownerName);
  if (qualifier === undefined || constructor === undefined || constructor !== scope.checker.getTypeSymbol(info.receiver.type)
    || scope.checker.getSymbolName(qualifier) !== "Number" || scope.checker.getSymbolName(constructor) !== "NumberConstructor"
    || !admit(scope, "edges", 2)) return null;
  const declaration = scope.checker.getSymbolValueDeclaration(qualifier);
  if (declaration === undefined || ast.kindName(declaration) !== "KindVariableDeclaration") return null;
  const source = referenceTo(scope, scope.program, declaration);
  return source !== null && OpenedProgram.file(scope.program, source.module)?.bundledLibrary === true ? name : null;
}

function nativeExtentOf(scope: CaptureScope, info: CheckedMember, primary: Node, key: RawMemberKey): Extract<RawMemberUse, { readonly kind: "property" }>["nativeExtent"] {
  if (key.kind !== "text" || key.value !== OpenedProgram.sourceProfile(scope.program).extentMember || info.accessMode !== "read" || info.callCallee
    || info.selectedDeclaration !== primary || info.selectedReadDeclaration !== primary || info.sourceReadType === undefined)
    return null;
  if (!admit(scope, "edges")) return null;
  const { ast } = scope.checked;
  if (ast.kindName(primary) !== "KindPropertySignature") return null;
  if (!scope.shape.isNumberLike(info.sourceReadType)) {
    if (!info.optionalChain || !admit(scope, "edges")) return null;
    const annotation = ast.typeNode(primary);
    if (annotation === undefined || info.property?.optional !== false) return null;
    const field = sourceType(scope, { kind: "annotation", node: annotation });
    if (field === undefined || field.causes.length !== 0 || !scope.shape.isNumberLike(field.type)) return null;
  }
  const parent = ast.parent(primary);
  if (parent === undefined || ast.kindName(parent) !== "KindInterfaceDeclaration") return null;
  const receiver = info.receiver.type;
  const native = scope.shape.acquireNativeArrayType(receiver, nativeCaptureAdmission(scope));
  if (native.kind === "refused" || !admit(scope, "edges")) return null;
  const name = ast.name(parent);
  if (name === undefined) return null;
  if (native.kind === "complete" && !scope.shape.isTypeReference(receiver)) return null;
  const actualOwner = scope.checker.getSymbolAtLocation(name);
  if (actualOwner === undefined) return null;
  if (native.kind === "complete")
    return actualOwner === scope.checker.getTypeSymbol(scope.shape.getTypeReferenceTarget(receiver)) ? "array-extent" : null;
  const authored = sourceType(scope, { kind: "expression", node: info.receiver.expression });
  if (authored === undefined || authored.causes.length !== 0) return null;
  let primitive: Type | undefined = authored.type;
  if (!scope.shape.isStringLike(primitive)) {
    if (!info.optionalChain || !admit(scope, "edges")) return null;
    primitive = scope.shape.getNonNullableType(primitive);
    if (primitive === undefined || !scope.shape.isStringLike(primitive)) return null;
  }
  if (!admit(scope, "edges")) return null;
  return actualOwner === scope.checker.getTypeSymbol(receiver)
    && actualOwner === scope.checker.getTypeSymbol(scope.shape.getApparentType(primitive)) ? "string-extent" : null;
}

function capturedStaticFamilyQualifier(scope: CaptureScope, receiver: RawNodeRef, type: Type,
  member: Node): RawStaticFamilyQualifier | null {
  if (!scope.shape.isIntersection(type) || !admit(scope, "edges")) return null;
  const syntax = scope.syntaxOf(receiver.node);
  if (syntax?.kind !== "Identifier" && syntax?.kind !== "ParenthesizedExpression" && syntax?.kind !== "BinaryExpression") return null;
  const terminal = classQualifierTerminalOf<Hir.SyntaxPhase>(syntax, () => admit(scope, "edges"), () => {});
  if (terminal === null || !admit(scope, "edges", 2)) return null;
  const source = scope.sourceNodes[terminal.id];
  if (source === undefined || scope.ownNodes.get(source) !== terminal.id)
    return throwInvariant(invariant("A static family qualifier must retain its own checked name."));
  const symbol = scope.checker.getSymbolAtLocation(source);
  if (symbol === undefined) return null;
  const target = scope.checker.getAliasStep(symbol)?.kind === "symbol" ? scope.checker.getAliasedSymbol(symbol) : symbol;
  const family = scope.checked.sourceFacts.getFact(target, providerTypeFamilyFactKey);
  if (target === undefined || family === undefined || !admit(scope, "edges", 3)) return null;
  const { ast } = scope.checked;
  const owner = ast.parent(member);
  const value = scope.checker.getSymbolValueDeclaration(target);
  if (owner === undefined || ast.kindName(owner) !== "KindClassDeclaration" || value === undefined || ast.kindName(value) !== "KindVariableDeclaration")
    return null;
  const selected = providerFactOf(scope, member);
  const declaring = providerFactOf(scope, owner);
  if (selected?.memberId === undefined || declaring?.exportId === undefined || !sameProviderExport(selected, declaring)) return null;
  let arity: number | null = null;
  for (const variant of family.variants) {
    if (!admit(scope, "edges", 2)) return null;
    if (!sameProviderExport(variant.declaration, declaring)) continue;
    if (arity !== null) return throwInvariant(invariant("A static family qualifier must select one actual declaring variant."));
    arity = variant.sourceTypeArgumentCount;
  }
  if (arity === null || !admit(scope, "edges")) return null;
  for (const facet of scope.shape.getUnionOrIntersectionTypes(type)) {
    if (!admit(scope, "edges", 2)) return null;
    const classSymbol = scope.checker.getTypeSymbol(facet);
    if (classSymbol === undefined || scope.checker.getSymbolValueDeclaration(classSymbol) !== owner) continue;
    const valueDeclaration = referenceTo(scope, scope.program, value);
    const variant = referenceTo(scope, scope.program, owner);
    if (scope.meter.refusal !== null || !admit(scope, "facts")) return null;
    if (valueDeclaration === null || variant === null)
      return throwInvariant(invariant("A static family qualifier must retain the actual family declaration and its selected class."));
    return { terminal: { module: receiver.module, node: terminal.id }, valueDeclaration, variant, typeArgumentCount: arity };
  }
  return null;
}

interface PendingMappedMember {
  readonly symbol: CheckerSymbol;
  readonly receiverType: RawTypeId;
  member: number | null;
  field: PrimitiveFieldSource | null;
}

function capturedNamespaceCallUse(scope: CaptureScope, occurrence: RawNodeRef, receiver: RawNodeRef, info: CheckedMemberAccess,
  viewRead: { readonly position: RawComponentId; readonly answer: ResolvedSourceTypeInfo } | null):
  Extract<RawMemberUse, { readonly kind: "namespace-call" }> | null {
  if ("argument" in info || !info.callCallee || info.optionalChain || info.accessMode !== "read"
    || info.selectedDeclaration === undefined || info.sourceReadType === undefined) return null;
  const ast = scope.checked.ast;
  if (ast.kindName(info.receiver.expression) !== "KindIdentifier" || ast.kindName(info.selectedDeclaration) !== "KindFunctionDeclaration")
    return null;
  if (!admit(scope, "edges", 4)) return null;
  const access = scope.syntaxOf(occurrence.node);
  const invocation = access?.parent == null ? undefined : scope.syntaxOf(access.parent);
  if (access?.kind !== "PropertyAccessExpression" || invocation?.kind !== "CallExpression"
    || invocation.questionDotToken !== null || invocation.expression.id !== access.id) return null;
  const qualifier = scope.checker.getSymbolAtLocation(info.receiver.expression);
  const namespace = scope.checker.getTypeSymbol(info.receiver.type);
  if (qualifier === undefined || namespace === undefined || scope.checker.getAliasStep(qualifier)?.kind !== "symbol"
    || scope.checker.getAliasedSymbol(qualifier) !== namespace
    || ast.kindName(scope.checker.getSymbolValueDeclaration(namespace)) !== "KindSourceFile") return null;
  const property = info.property;
  if (property === null || property.symbol !== info.sourceSymbol)
    return throwInvariant(invariant("A namespace call requires its actual exported checker member."));
  const terminal = scope.checker.getAliasStep(property.symbol)?.kind === "symbol"
    ? scope.checker.getAliasedSymbol(property.symbol) : property.symbol;
  if (terminal !== info.selectedSymbol) return throwInvariant(invariant("A namespace export must retain its actual selected callable symbol."));
  if (!admit(scope, "facts", 2)) return null;
  const declarations: RawNodeRef[] = [];
  const sources = scope.checker.getSymbolDeclarations(terminal);
  let selected = false;
  for (let position = 0; position < sources.length; position += 1) {
    if (!admit(scope, "edges")) return null;
    const source = sources[position];
    if (source === undefined)
      return throwInvariant(invariant("A namespace callable export retains its actual declaration group."));
    if (ast.kindName(source) !== "KindFunctionDeclaration") continue;
    if (!admit(scope, "facts")) return null;
    const declaration = referenceTo(scope, scope.program, source);
    if (scope.meter.refusal !== null) return null;
    if (declaration === null) return throwInvariant(invariant("A namespace callable belongs to the captured module graph."));
    declarations.push(declaration);
    selected ||= source === info.selectedDeclaration;
  }
  if (!selected) return throwInvariant(invariant("A namespace call retains the selected declaration in its actual export group."));
  const read = rawType(scope, () => viewRead?.answer ?? withoutTypeCause(info.sourceReadType),
    viewRead?.position ?? component(scope, occurrence, null), null);
  return read === null || !admit(scope, "facts") ? null
    : { kind: "namespace-call", occurrence, receiver, name: property.name, declarations, read };
}

function capturedMemberUse(scope: CaptureScope, occurrence: RawNodeRef, info: CheckedMemberAccess,
  viewRead: { readonly position: RawComponentId; readonly answer: ResolvedSourceTypeInfo } | null): RawMemberUse | null {
  const selector = scope.fieldSelectors?.get(occurrence.node);
  if (selector !== undefined) {
    if (!admit(scope, "edges")) return null;
    const nativeFormal = info.receiver.valueDeclaration;
    const formal = nativeFormal === undefined ? null : referenceTo(scope, scope.program, nativeFormal);
    if (scope.meter.refusal !== null) return null;
    if (formal === null || !sameSource(formal, selector.formal)) {
      const actual = scope.syntaxOf(selector.receiver.node);
      if (actual === undefined) return throwInvariant(invariant("A selector receiver retains its actual authored occurrence."));
      return layoutSyntaxFault(scope, actual, "A physical field selector must read its own authored formal.");
    }
  }
  if ("selectedIndex" in info && info.selectedIndex !== undefined)
    throw new TypeError("front: selected index-backed property transport is not implemented");
  const receiver = referenceTo(scope, scope.program, info.receiver.expression);
  if (scope.meter.refusal !== null) return null;
  if (receiver === null) return throwInvariant(invariant("A selected member receiver requires its actual source occurrence."));
  const namespace = capturedNamespaceCallUse(scope, occurrence, receiver, info, viewRead);
  if (scope.meter.refusal !== null || namespace !== null) return namespace;
  let key: RawNodeRef | null = null;
  if ("argument" in info) {
    if (!admit(scope, "edges")) return null;
    key = referenceTo(scope, scope.program, info.argument.expression);
    if (scope.meter.refusal !== null) return null;
    if (key === null) return throwInvariant(invariant("A named bracket selection requires its actual source key operand."));
  }
  const selectedMember = info.selectedDeclaration;
  const ast = scope.checked.ast;
  if (key === null && selectedMember !== undefined && ast.kindName(selectedMember) === "KindEnumMember"
      && ast.kindName(info.receiver.expression) === "KindIdentifier" && info.accessMode === "read" && !info.callCallee) {
    if (!admit(scope, "edges")) return null;
    const parent = ast.parent(selectedMember);
    const enumName = parent === undefined ? undefined : ast.name(parent);
    const enumSymbol = enumName === undefined ? undefined : scope.checker.getSymbolAtLocation(enumName);
    const qualifier = scope.checker.getSymbolAtLocation(info.receiver.expression);
    if (enumSymbol !== undefined && qualifier !== undefined && scope.checker.getTypeSymbol(info.receiver.type) === enumSymbol) {
      const target = qualifier === enumSymbol ? qualifier : scope.checker.getAliasStep(qualifier)?.kind === "symbol"
        ? scope.checker.getAliasedSymbol(qualifier) : undefined;
      if (target === enumSymbol) {
        if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
        const nominal = scope.checker.getSymbolValueDeclaration(enumSymbol);
        if (nominal === undefined || ast.kindName(nominal) !== "KindEnumDeclaration")
          return throwInvariant(invariant("A selected enum member must have its actual nominal owner."));
        const owner = referenceTo(scope, scope.program, nominal);
        const member = referenceTo(scope, scope.program, selectedMember);
        if (scope.meter.refusal !== null) return null;
        if (owner === null || member === null)
          return throwInvariant(invariant("The selected enum and member belong to the actual source domain."));
        return { kind: "enum", occurrence, receiver, owner, member };
      }
    }
  }
  const receiverComponent = component(scope, receiver, null);
  if (receiverComponent === null) return null;
  const methodResult = preparedMethodResult(methodCallRead(scope, info.receiver.expression, info.receiver.type), info.receiver.type);
  if (scope.meter.refusal !== null) return null;
  const declared = declaredReceiverSource(scope, info.receiver);
  const receiverSource = declared !== null && "Kind" in declared ? declared : null;
  const receiverUse = receiverSource === null ? null : receiverBindingUse(scope, info.receiver.type, receiverSource);
  if (scope.meter.refusal !== null) return null;
  const construction = constructCallRead(scope, info.receiver.expression, info.receiver.type)?.construction;
  if (scope.meter.refusal !== null) return null;
  const receiverType = rawType(scope, () => withoutTypeCause(info.receiver.type), receiverComponent, receiverSource,
    declared !== null && !("Kind" in declared) ? declared : receiverUse ?? methodResult ?? construction?.result ?? null);
  if (receiverType === null || receiverComponent === null) return null;
  const property = info.property;
  if (property === null || property.symbol !== info.sourceSymbol)
    return throwInvariant(invariant("A selected property must show its actual native source member."));
  if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
  const primary = scope.checker.getSymbolValueDeclaration(property.symbol);
  if (primary === undefined) {
    if (selector !== undefined || info.selectedSymbol !== property.symbol || info.selectedDeclaration !== undefined
      || info.selectedReadDeclaration !== undefined || info.selectedWriteDeclaration !== undefined)
      throw new TypeError("front: a synthetic member use must select its actual receiver property");
    if (scope.shape.isUnion(info.receiver.type) && info.accessMode === "read"
      && !info.callCallee && info.sourceReadType !== undefined && property.rootSymbols.length > 1) {
      if (!admit(scope, "facts", 2)) return null;
      const captured = capturedMemberSources(scope, property, { kind: "text", value: property.name }, null);
      if (captured === null) return null;
      const member = captured.header;
      if (member.readKind !== "property") throw new TypeError("front: a shared structural read requires property declarations");
      const read = rawType(scope, () => viewRead?.answer ?? withoutTypeCause(info.sourceReadType),
        viewRead?.position ?? component(scope, occurrence, null), null);
      if (read === null || !admit(scope, "facts", 3)) return null;
      const writeDeclarations: readonly RawNodeRef[] = [];
      return { kind: "property", occurrence, receiver, receiverType, receiverComponent, access: info.accessMode,
        callCallee: false, optionalChain: info.optionalChain, key, nativeExtent: null, staticFamilyQualifier: null,
        selectedDeclaration: null, selectedDeclarations: member.declarations, readDeclarations: member.declarations,
        writeDeclarations, read, write: null, arms: [{ kind: "member", receiver: receiverComponent, member,
          readDeclarations: member.declarations, writeDeclarations }] };
    }
    if (!admit(scope, "facts")) return null;
    const selection: PendingMappedMember = { symbol: property.symbol, receiverType, member: null, field: null };
    captureFacts(scope, selection);
    if (scope.meter.refusal !== null) return null;
    if (selection.member === null) throw new TypeError("front: the selected synthetic property is not a mapped member of its actual receiver");
    const fieldRead = captureFieldSource(selection.field, info.sourceReadType);
    const read = info.sourceReadType === undefined ? null : rawType(scope, () => viewRead?.answer ?? withoutTypeCause(info.sourceReadType),
      viewRead?.position ?? component(scope, occurrence, null), fieldRead?.annotation ?? null, fieldRead?.arm ?? null);
    if (info.sourceReadType !== undefined && read === null) return null;
    const fieldWrite = captureFieldSource(selection.field, info.sourceWriteType);
    const write = info.sourceWriteType === undefined ? null : rawType(scope, () => withoutTypeCause(info.sourceWriteType),
      component(scope, occurrence, null), fieldWrite?.annotation ?? null, fieldWrite?.arm ?? null);
    if (info.sourceWriteType !== undefined && write === null || !admit(scope, "facts", 4)) return null;
    const declarations: readonly RawNodeRef[] = [];
    return { kind: "property", occurrence, receiver, receiverType, receiverComponent, access: info.accessMode,
      callCallee: info.callCallee, optionalChain: info.optionalChain, key, nativeExtent: null, staticFamilyQualifier: null,
      selectedDeclaration: null, selectedDeclarations: declarations, readDeclarations: declarations, writeDeclarations: declarations,
      read, write, arms: [{ kind: "mapped", receiver: receiverComponent, member: selection.member, name: property.name }] };
  }
  const captured = capturedDeclaredMember(scope, property, primary);
  if (captured === null) return null;
  const member = captured.header;
  if (selector !== undefined) {
    if (info.optionalChain || member.optional || member.readKind !== "property" || info.accessMode !== "read" || info.callCallee) {
      const actual = scope.syntaxOf(occurrence.node);
      if (actual === undefined) return throwInvariant(invariant("A field selector retains its actual authored property access."));
      return layoutSyntaxFault(scope, actual, "A physical field selector must read one non-optional stored property.");
    }
    scope.fieldSelectors?.delete(occurrence.node);
  }
  const source = (declaration: Node | undefined): RawNodeRef | null => {
    if (declaration === undefined) return null;
    if (!admit(scope, "edges")) return null;
    const reference = referenceTo(scope, scope.program, declaration);
    if (scope.meter.refusal !== null) return null;
    return reference ?? throwInvariant(invariant("A selected member declaration belongs to the actual captured source domain."));
  };
  const selected = source(info.selectedDeclaration);
  if (scope.meter.refusal !== null) return null;
  if (selected === null) throw new TypeError("front: selected property transport requires its actual source declaration");
  if (selectedMember === undefined || !captured.declarations.has(selectedMember))
    throw new TypeError("front: the selected declaration is missing from its actual receiver member inventory");
  const staticFamilyQualifier = capturedStaticFamilyQualifier(scope, receiver, info.receiver.type, selectedMember);
  if (scope.meter.refusal !== null) return null;
  if (selector === undefined && snapshotDeclaration(scope.program, selected)) {
    if (!admit(scope, "edges")) return null;
    const owner = ast.parent(primary);
    if (owner !== undefined && ast.kindName(owner) === "KindInterfaceDeclaration") {
      const target = scope.shape.getTypeReferenceTarget(info.receiver.type) ?? info.receiver.type;
      const declarations = nativeInterfaceDeclarations(scope, target);
      if (declarations === null) return null;
      if (declarations?.length === 1) {
        const application = nativeInterfaceApplication(scope, info.receiver.type);
        if (application === null || retainInterfaceDescription(scope, application) === null) return null;
      }
    }
  }
  const readDeclaration = source(info.selectedReadDeclaration);
  if (scope.meter.refusal !== null) return null;
  if (member.readKind === "method" && readDeclaration !== null &&
    (info.selectedReadDeclaration === undefined || !captured.declarations.has(info.selectedReadDeclaration)))
    return throwInvariant(invariant("A method read must belong to the actual checker member group."));
  const writeDeclaration = source(info.selectedWriteDeclaration);
  if (scope.meter.refusal !== null) return null;
  if (member.readonly && writeDeclaration !== null) {
    if (!admit(scope, "edges")) return null;
    if (!info.writable || info.selectedWriteDeclaration !== primary || member.readKind !== "property")
      return throwInvariant(invariant("A selected readonly storage write requires its actual writable declaration."));
  }
  const readComponent = info.sourceReadType === undefined ? null : viewRead?.position ?? component(scope, occurrence, null);
  if (scope.meter.refusal !== null) return null;
  const resultReceiver = methodResult?.carrier === "array" ? methodResult : null;
  if (resultReceiver !== null && member.readKind === "method" && !admit(scope, "facts")) return null;
  const binding: MemberBindingUse | ResultMemberBindingUse | null = member.readKind !== "method" ? null
    : receiverUse !== null ? { kind: "member", receiver: receiverUse, declarations: captured.declarations }
    : resultReceiver !== null ? { kind: "result-member", receiver: resultReceiver, declarations: captured.declarations } : null;
  const methodCallee = member.readKind === "method" && info.callCallee ? methodCalleeUse(scope, info, binding) : null;
  if (scope.meter.refusal !== null) return null;
  const readUse = methodCallee ?? binding;
  const primitive = member.readKind === "property" ? primitiveFieldSource(scope, property, primary, info.sourceReadType ?? info.sourceWriteType) : null;
  if (scope.meter.refusal !== null) return null;
  const fieldRead = captureFieldSource(primitive, info.sourceReadType);
  const accessorRead = member.readKind === "accessor"
    ? primitiveAccessorAnnotation(scope, info.selectedReadDeclaration, info.sourceReadType, "getter") : null;
  if (scope.meter.refusal !== null) return null;
  const read = info.sourceReadType === undefined ? null
    : rawType(scope, () => viewRead?.answer ?? withoutTypeCause(info.sourceReadType), readComponent, fieldRead?.annotation ?? accessorRead,
      readUse ?? fieldRead?.arm ?? null);
  if (info.sourceReadType !== undefined && read === null) return null;
  const writeComponent = info.sourceWriteType === undefined ? null : component(scope, occurrence, null);
  if (scope.meter.refusal !== null) return null;
  const fieldWrite = captureFieldSource(primitive, info.sourceWriteType);
  const accessorWrite = member.readKind === "accessor"
    ? primitiveAccessorAnnotation(scope, info.selectedWriteDeclaration, info.sourceWriteType, "setter") : null;
  if (scope.meter.refusal !== null) return null;
  const write = info.sourceWriteType === undefined ? null
    : rawType(scope, () => withoutTypeCause(info.sourceWriteType), writeComponent, fieldWrite?.annotation ?? accessorWrite, fieldWrite?.arm ?? null);
  if (info.sourceWriteType !== undefined && write === null) return null;
  if (!admit(scope, "facts") || !admit(scope, "edges")) return null;
  const readDeclarations = readDeclaration === null ? [] : member.readKind === "method" ? member.declarations : [readDeclaration];
  const writeDeclarations = writeDeclaration === null ? [] : [writeDeclaration];
  if (!("argument" in info) && selector === undefined && read !== null && viewRead !== null) {
    const constant = standardNumberConstant(scope, info, primary, selected, member.key);
    if (scope.meter.refusal !== null) return null;
    if (constant !== null) return { kind: "number-constant", occurrence, receiver, member: selected, constant, read };
  }
  const nativeExtent = !("argument" in info) && selector === undefined ? nativeExtentOf(scope, info, primary, member.key) : null;
  if (scope.meter.refusal !== null) return null;
  return { kind: "property", occurrence, receiver, receiverComponent, receiverType, key, access: info.accessMode, callCallee: info.callCallee,
    optionalChain: info.optionalChain, selectedDeclaration: selected,
    selectedDeclarations: member.declarations, readDeclarations, writeDeclarations, read, write, nativeExtent, staticFamilyQualifier,
    arms: [{ kind: "member", receiver: receiverComponent, member,
      readDeclarations, writeDeclarations }] };
}

function snapshotDeclaration(program: CheckedProgram, reference: RawNodeRef): boolean {
  return OpenedProgram.file(program, reference.module)?.origin.kind === "snapshot";
}

function hasFixedArrayMarker(scope: CaptureScope, declaration: Node, symbol: CheckerSymbol | undefined,
  written: Node | undefined): boolean {
  const matches = (subject: Node | CheckerSymbol | undefined): boolean => {
    if (subject === undefined || !admit(scope, "edges")) return false;
    const fact = scope.checked.sourceFacts.getFact(subject, sourceMarkerFactKey);
    return fact?.kind === "type-marker" && fact.marker === "fixed-array";
  };
  return matches(declaration) || matches(symbol) || (written !== declaration && matches(written));
}

function closedCoreInventory(program: CheckedProgram): Pick<CaptureScope,
  "emptyCoreInventory" | "emptyApplicationProviders" | "emptyObservationInventory" | "closedApplicationRoles" | "closedCheckerExtensions" |
  "registeredFixedArrayTypes" | "registeredPointerTypes" | "sourcePrimitiveFacts"> {
  const contributions = OpenedProgram.contributions(program);
  const table = OpenedProgram.table(program);
  const noRoles = OpenedProgram.libraryData(program).every(entry => entry.roles.length === 0);
  const closedCheckerExtensions = contributions.compilerExtensions.length === 0 &&
    ExtensionTable.entries(table).every(entry => entry.kind === "semantics-module" || entry.kind === "declaration-provider");
  const semantics = ExtensionTable.semantics(table);
  const closedApplicationRoles = noRoles && closedCheckerExtensions;
  const closedOrdinaryApplication = closedApplicationRoles &&
    semantics.every(module => module.exports.every(entry => entry.kind !== "call-marker"));
  const emptyApplicationProviders = closedOrdinaryApplication && contributions.declarationProviders.length === 0 &&
    ExtensionTable.entries(table).every(entry => entry.kind === "semantics-module");
  return {
    closedCheckerExtensions,
    closedApplicationRoles,
    emptyApplicationProviders,
    sourcePrimitiveFacts: !closedCheckerExtensions || semantics.some(module => module.exports.some(entry => entry.kind === "source-primitive")),
    registeredFixedArrayTypes: semantics.some(module =>
      module.exports.some(entry => entry.kind === "type-marker" && entry.marker === "fixed-array")),
    registeredPointerTypes: semantics.some(module =>
      module.exports.some(entry => entry.kind === "type-marker" && (entry.marker === "pointer" || entry.marker === "raw-pointer"))),
    emptyCoreInventory: emptyApplicationProviders && semantics.every(module => module.exports.every(entry => entry.kind === "source-primitive")),
    emptyObservationInventory: closedOrdinaryApplication && contributions.dataLayouts.length === 0,
  };
}

function declarationPassing(scope: CaptureScope, node: Node | undefined): Extract<ArgumentPassingFact, { readonly role: "declaration" }> | undefined {
  const fact = scope.checked.sourceFacts.getFact(node, argumentPassingFactKey);
  if (fact !== undefined && fact.role !== "declaration")
    return throwInvariant(invariant("A signature parameter's passing fact must belong to its actual declaration."));
  return fact;
}

function coreFacts(node: RawNodeRef, scope: CaptureScope, noLayoutQuery: boolean,
  provider: RawCoreCapture["provider"], markers: RawCoreCapture["markers"]): RawCoreCapture {
  const proven = <Value>(value: Value): RawFact<Value> => scope.emptyCoreInventory ? available(value) : notProvided();
  return {
    node, provider, markers, pointerType: proven(null),
    pointerOperation: proven(null), metadata: proven(null), layout: proven(null), field: proven(null), fieldBinding: proven(null),
    recordBinding: proven(null), layoutQuery: noLayoutQuery ? available(null) : notProvided(), attribute: proven(null), safety: proven(null),
    argumentPassing: proven(null), flowState: proven(null),
  };
}

function sourceStorageRepresentation(scope: CaptureScope, kind: string, node: NodeId, annotation: RawTypeId | null): boolean {
  if (kind === "KindClassDeclaration" || kind === "KindClassExpression" || kind === "KindConstructor"
    || kind === "KindPropertyDeclaration" || kind === "KindPropertySignature" || kind === "KindInterfaceDeclaration" || kind === "KindTypeAliasDeclaration"
    || kind === "KindFunctionDeclaration" || kind === "KindMethodDeclaration"
    || kind === "KindMethodSignature" || kind === "KindGetAccessor") return true;
  if (kind !== "KindParameter" && annotation === null) return false;
  if (!admit(scope, "edges")) return false;
  if (annotation !== null) {
    const form = scope.tables.types[annotation]?.form;
    if (form?.kind !== "available" || !(form.value.kind === "structure" || form.value.kind === "mapped-projection" || form.value.kind === "union" ||
      (form.value.kind === "declared" && form.value.facet === "instance" || form.value.kind === "merged-interface-dependency")
      && form.value.nativeArrayReadonly === null)) return false;
  }
  const source = scope.syntaxOf(node);
  if (source === undefined || source.parent === null) return false;
  const parent = scope.syntaxOf(source.parent);
  if (source.kind === "Parameter") return parent?.kind === "Constructor";
  if (parent?.kind === "UnionType") return true;
  return (parent?.kind === "Parameter" || parent?.kind === "VariableDeclaration" || parent?.kind === "PropertyDeclaration"
    || parent?.kind === "PropertySignature" || parent?.kind === "FunctionDeclaration" || parent?.kind === "MethodDeclaration"
    || parent?.kind === "MethodSignature" || parent?.kind === "GetAccessor" || parent?.kind === "TypeAliasDeclaration" || parent?.kind === "ParenthesizedType")
    && parent.type === source;
}

function capturedPointerType(scope: CaptureScope, node: Node): RawFact<RawPointerType | null> | null {
  if (!admit(scope, "edges")) return null;
  const facts = scope.checked.sourceFacts;
  const pointer = facts.getFact(node, pointerFactKey);
  const raw = facts.getFact(node, rawPointerFactKey);
  if (pointer === undefined && raw === undefined) return available(null);
  const reference = scope.checked.ast.as.AsTypeReferenceNode(node);
  const arguments_ = reference?.TypeArguments?.Nodes;
  if (raw !== undefined) {
    if (pointer !== undefined || reference === undefined || arguments_ !== undefined && arguments_.length !== 0)
      return throwInvariant(invariant("A raw address must retain its actual opaque authored type without a pointee."));
    return admit(scope, "facts") ? available({ kind: "raw-address" }) : null;
  }
  if (pointer === undefined || arguments_?.length !== 1 || arguments_[0] !== pointer.pointee)
    return throwInvariant(invariant("A typed pointer must retain its actual authored pointee occurrence."));
  if (!admit(scope, "facts") || !admit(scope, "edges")) return null;
  const pointee = requiredCallReference(scope, pointer.pointee);
  return pointee === null ? null : available({ kind: "typed-location", pointee, mutability: pointer.mutability });
}

function markerField(scope: CaptureScope, field: FieldFact): RawFieldMarker | null {
  const typeNode = referenceTo(scope, scope.program, field.type);
  if (typeNode === null) return scope.meter.refusal !== null ? null
    : throwInvariant(invariant("A field marker must retain its actual authored type node."));
  return { name: field.name, typeNode, readonly: field.readonly === true };
}

function capturedMarkers(scope: CaptureScope, node: Node, occurrence: NodeId): RawMarkers | undefined | null {
  if (scope.emptyCoreInventory) return undefined;
  const facts = scope.checked.sourceFacts;
  const structure = facts.getFact(node, structFactKey);
  const field = facts.getFact(node, fieldFactKey);
  const defaultValue = facts.getFact(node, defaultValueFactKey);
  const jsString = facts.getFact(node, sourceMarkerFactKey)?.marker === "js-string";
  if (structure === undefined && field === undefined && defaultValue === undefined && !jsString) return undefined;
  if (!admit(scope, "facts")) return null;
  let capturedStruct: RawMarkers["struct"] = null;
  if (structure !== undefined) {
    if (!admit(scope, "facts")) return null;
    const supplied = structure.fields;
    let fields: RawFact<readonly RawFieldMarker[]> = notProvided();
    if (supplied !== undefined) {
      const entries: RawFieldMarker[] = [];
      for (let index = 0; index < supplied.length; index += 1) {
        if (!admit(scope, "facts") || !admit(scope, "edges")) return null;
        const entry = supplied[index];
        if (entry === undefined) return throwInvariant(invariant("A struct marker's authored field inventory must be dense."));
        const capture = markerField(scope, entry);
        if (capture === null) return null;
        entries.push(capture);
      }
      fields = available(entries);
    }
    capturedStruct = { valueType: structure.valueType, fields };
  }
  let capturedField: RawFieldMarker | null = null;
  if (field !== undefined) {
    if (!admit(scope, "facts") || !admit(scope, "edges")) return null;
    capturedField = markerField(scope, field);
    if (capturedField === null) return null;
  }
  let capturedDefault: RawMarkers["defaultValue"] = null;
  if (defaultValue !== undefined) {
    if (!admit(scope, "facts") || !admit(scope, "edges")) return null;
    const typeNode = referenceTo(scope, scope.program, defaultValue.type);
    if (typeNode === null) return scope.meter.refusal !== null ? null
      : throwInvariant(invariant("A default-value marker must retain its actual authored type node."));
    capturedDefault = { typeNode };
  }
  let application: RawMarkers["application"] = available(null);
  if ((structure !== undefined || field !== undefined || defaultValue !== undefined) && scope.checked.ast.kindName(node) === "KindCallExpression") {
    const selected = scope.callCore.get(occurrence);
    const marker = selected === "base-initialization" ? undefined
      : selected !== "ordinary" && selected?.role === "target-default" ? selected.application : selected;
    application = marker !== undefined && marker !== "ordinary" && (marker.role === "struct" && structure !== undefined
      || marker.role === "field" && field !== undefined || marker.role === "default-value" && defaultValue !== undefined)
      ? available(marker) : { kind: "unavailable", reason: "incomplete-association", causes: [] };
  }
  return { struct: capturedStruct, field: capturedField, defaultValue: capturedDefault, jsString, application };
}

function providerFactOf(scope: CaptureScope, node: Node) {
  const facts = scope.checked.sourceFacts;
  let fact = facts.getFact(node, providerVirtualDeclarationFactKey);
  if (fact === undefined) {
    const name = scope.checked.ast.name(node);
    if (name !== undefined) fact = facts.getFact(scope.checker.getSymbolAtLocation(name), providerVirtualDeclarationFactKey);
  }
  return fact;
}

function sameProviderExport(left: NonNullable<ReturnType<typeof providerFactOf>>, right: NonNullable<ReturnType<typeof providerFactOf>>): boolean {
  return left.providerId === right.providerId && left.providerVersion === right.providerVersion
    && left.providerModuleId === right.providerModuleId && left.moduleSpecifier === right.moduleSpecifier && left.exportId === right.exportId
    && left.artifactFileName === right.artifactFileName;
}

function providerDeclaration(scope: CaptureScope, node: Node, reference: RawNodeRef): RawProviderDeclaration | null | undefined {
  const fact = providerFactOf(scope, node);
  if (fact === undefined || fact.exportId === undefined) return undefined;
  const module = OpenedProgram.moduleAt(scope.program, fact.artifactFileName);
  const input = module === undefined ? undefined : OpenedProgram.file(scope.program, module);
  if (input === undefined || input.origin.kind !== "session-document")
    return throwInvariant(invariant("A provider declaration must retain its actual admitted session document."));
  const provider = input.origin.document.provider;
  if (provider.providerId !== fact.providerId || provider.providerVersion !== fact.providerVersion
    || provider.providerModuleId !== fact.providerModuleId || provider.moduleSpecifier !== fact.moduleSpecifier)
    return throwInvariant(invariant("A provider declaration fact must agree with its actual admitted provider identity."));
  if (reference.module !== module) return undefined;
  const kind = scope.checked.ast.kindName(node);
  if (kind === "KindExportSpecifier" || kind === "KindImportSpecifier") return undefined;
  if (!admit(scope, "facts")) return null;
  const identity = { module: provider, exportId: fact.exportId, memberId: fact.memberId ?? null, signatureId: fact.signatureId ?? null };
  const read = input.nominalHoldingOf;
  if (read !== undefined && identity.memberId === null && identity.signatureId === null
    && (kind === "KindClassDeclaration" || kind === "KindInterfaceDeclaration")) {
    if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
    const nominalHolding = read({ providerId: provider.providerId, providerVersion: provider.providerVersion,
      moduleSpecifier: provider.moduleSpecifier, providerModuleId: provider.providerModuleId, exportId: identity.exportId });
    if (nominalHolding === "by-reference" || nominalHolding === "in-place")
      return { node: reference, identity, nominalHolding, wellKnownDeclaration: notProvided() };
    if (nominalHolding !== null) return throwInvariant(invariant("A provider nominal holding has one selected native representation."));
  }
  const resultLocationOf = input.resultLocationOf;
  if (resultLocationOf !== undefined && identity.signatureId !== null) {
    if (!admit(scope, "edges")) return null;
    const resultLocation = resultLocationOf(identity);
    if (resultLocation === "byref-readonly" || resultLocation === "byref-readwrite") {
      if (!admit(scope, "facts")) return null;
      return { node: reference, identity, resultLocation, wellKnownDeclaration: notProvided() };
    }
    if (resultLocation !== null) return throwInvariant(invariant("A provider signature has one selected native result location mode."));
  }
  return { node: reference, identity, wellKnownDeclaration: notProvided() };
}

function capturedUnsafeContext(scope: CaptureScope, node: Node, occurrence: RawNodeRef, receipt: RawProviderDeclaration,
  args: readonly RawAuthoredArgument[], result: Type): RawSafety | null | undefined {
  const providers = OpenedProgram.contributions(scope.program).safetyProviders;
  if (providers.length === 0) return undefined;
  const provider = receipt.identity;
  const { module } = provider;
  if (provider.memberId !== null || provider.signatureId === null) return undefined;
  for (const registered of providers) {
    if (!admit(scope, "edges", 5)) return null;
    if (registered.providerId !== module.providerId || registered.providerVersion !== module.providerVersion
      || registered.providerModuleId !== module.providerModuleId || registered.names.moduleSpecifier !== module.moduleSpecifier
      || registered.names.unsafeContextExport !== provider.exportId) continue;
    if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
    const argument = args[0];
    if (argument !== undefined && args.length === 1 && argument.kind === "value")
      return { family: "unsafe-context", operation: "expression", occurrence, provider, expression: argument.expression };
    if (argument !== undefined || !scope.shape.isVoidLike(result))
      return throwInvariant(invariant("A registered unsafe marker must have its selected unary or nullary signature."));
    if (!admit(scope, "edges", 3)) return null;
    const { ast } = scope.checked;
    const statement = ast.parent(node);
    const block = statement === undefined ? undefined : ast.parent(statement);
    const firstDirectStatement = block !== undefined && ast.kindName(block) === "KindBlock"
      && ast.statements(block)[0] === statement && ast.as.AsExpressionStatement(statement)?.Expression === node;
    return { family: "unsafe-context", operation: "remaining-block", occurrence, provider, firstDirectStatement };
  }
  return undefined;
}

/** The type at one position (component); each position has its own row, so a row's component is where it was read. */
function withoutTypeCause(type: Type | undefined, typeSource?: Node): ResolvedSourceTypeInfo | undefined {
  return type === undefined ? undefined : typeSource === undefined ? { type, causes: [] } : { type, causes: [], typeSource };
}

function rawType(scope: CaptureScope, read: () => ResolvedSourceTypeInfo | undefined, position: RawComponentId | null,
  originalUse: OriginalTypeUse | null, bindingUse: TypeBindingUse | null = null, literalNode: Node | null = null,
  contextual = false, selectedPrimitive?: SelectedPrimitive): RawTypeId | null {
  if (position === null || !admit(scope, "facts")) return null;
  const answer = read();
  return scope.meter.refusal === null ? enqueueRawType(scope, answer, position, originalUse, bindingUse, literalNode, contextual, selectedPrimitive) : null;
}

function enqueueRawType(scope: CaptureScope, answer: ResolvedSourceTypeInfo | undefined, position: RawComponentId,
  originalUse: OriginalTypeUse | null, bindingUse: TypeBindingUse | null, literalNode: Node | null, contextual = false,
  selectedPrimitive?: SelectedPrimitive): RawTypeId {
  if (answer === undefined) return throwInvariant(invariant("The checker returned no type at a position that has one."));
  const id = rawTypeId(scope.tables.nextType++);
  const task: TypeCapture = { kind: "type", id, answer, position, originalUse, bindingUse, literalNode, contextual };
  scope.tables.pending.push(selectedPrimitive === undefined ? task : { ...task, selectedPrimitive });
  return id;
}

function backingEndpoints(edge: ResolvedCheckerBackingConstraint): readonly [ResolvedCheckedComponentEvidence, ResolvedCheckedComponentEvidence] {
  switch (edge.kind) {
    case "operator": return [edge.left, edge.right];
    case "index": return [edge.receiver, edge.index];
    case "write-fit": return [edge.source, edge.destination];
  }
}

type DirectWriteFit = Extract<ResolvedCheckerBackingConstraint, { readonly kind: "write-fit" }>;

function belongsToDirectBackingRow(scope: CaptureScope, edge: ResolvedCheckerBackingConstraint, reference: CheckerDiagnosticRef): boolean {
  const member = scope.diagnosticRoots.get(edge.diagnostic.diagnostic);
  return edge.application === undefined && member?.module === reference.module && member.index === reference.index && scope.ownNodes.has(edge.site)
    && (edge.kind !== "operator" || scope.ownNodes.has(edge.operation)) && (edge.kind !== "index" || scope.ownNodes.has(edge.access))
    && backingEndpoints(edge).every(endpoint => endpoint.application === undefined && endpoint.path.length === 0
      && endpoint.type === endpoint.root.type && scope.ownNodes.has(endpoint.root.node)
      && (endpoint.root.kind === "value" || endpoint.root.kind === "annotation" || endpoint.root.kind === "declaration"));
}

function directBackingRows(scope: CaptureScope): ReadonlyMap<number, readonly ResolvedCheckerBackingConstraint[] | DirectWriteFit | null> | null {
  const joined = new Map<number, ResolvedCheckerBackingConstraint[] | DirectWriteFit | null>();
  if (scope.diagnosticRoots.size === 0) return joined;
  if (!admit(scope, "facts")) return null;
  const edges = scope.checker.getBackingConstraints();
  const byRoot = new Map<CheckerDiagnostic, Map<CheckerDiagnostic, ResolvedCheckerBackingConstraint | null>>();
  for (let index = 0; index < edges.length; index += 1) {
    if (!admit(scope, "edges")) return null;
    const edge = edges[index];
    if (edge === undefined) return throwInvariant(invariant("Checker backing evidence must be dense."));
    const { root, diagnostic } = edge.diagnostic;
    if (scope.diagnosticRoots.get(root)?.module !== scope.module) continue;
    let original = byRoot.get(root);
    if (original === undefined) { original = new Map(); byRoot.set(root, original); }
    original.set(diagnostic, original.has(diagnostic) ? null : edge);
  }
  if (byRoot.size === 0) return joined;
  for (const [original, reference] of scope.diagnosticRoots) {
    if (!admit(scope, "edges")) return null;
    if (reference.module !== scope.module || joined.get(reference.index) === null) continue;
    const matches = byRoot.get(original);
    const first = matches?.values().next().value;
    const receipt = first?.diagnostic.rootCoverage;
    if (receipt?.kind === "unavailable" && matches?.size === 1 && first?.kind === "write-fit") {
      if (!admit(scope, "edges", 4)) return null;
      const diagnostic = first.diagnostic;
      joined.set(reference.index, !joined.has(reference.index) && receipt.root === original && diagnostic.root === original
        && diagnostic.diagnostic === original && diagnostic.candidate === undefined
        && belongsToDirectBackingRow(scope, first, reference) ? first : null);
      continue;
    }
    if (matches === undefined || receipt?.kind !== "complete" || receipt.root !== original
      || receipt.purpose.kind !== "other" || receipt.obligations.length !== matches.size) {
      joined.set(reference.index, null);
      continue;
    }
    const verified: ResolvedCheckerBackingConstraint[] = [];
    for (let ordinal = 0; ordinal < receipt.obligations.length; ordinal += 1) {
      if (!admit(scope, "edges")) return null;
      const obligation = receipt.obligations[ordinal];
      const edge = obligation === undefined ? undefined : matches.get(obligation.diagnostic);
      if (edge === undefined || edge === null || obligation?.kind !== "backing" || obligation.application !== undefined) break;
      if (!belongsToDirectBackingRow(scope, edge, reference)) break;
      verified.push(edge);
      matches.delete(obligation.diagnostic);
    }
    if (matches.size !== 0) { joined.set(reference.index, null); continue; }
    const previous = joined.get(reference.index);
    if (previous === undefined) joined.set(reference.index, verified);
    else if (previous !== null) {
      if ("kind" in previous) joined.set(reference.index, null);
      else for (const edge of verified) previous.push(edge);
    }
  }
  return joined;
}

function capturedSourceAt<Row>(scope: CaptureScope, rows: readonly Row[], node: NodeId, nodeOf: (row: Row) => NodeId): Row | undefined {
  let first = 0;
  let end = rows.length;
  while (first < end) {
    if (!admit(scope, "edges")) return undefined;
    const middle = first + Math.floor((end - first) / 2);
    const row = rows[middle];
    if (row === undefined) return throwInvariant(invariant("Captured source rows must be dense."));
    const captured = nodeOf(row);
    if (captured === node) return row;
    if (captured < node) first = middle + 1;
    else end = middle;
  }
  return undefined;
}

function captureDiagnosticCoverage(scope: CaptureScope, diagnostics: readonly Diagnostic[],
  annotations: RawModule["annotations"], views: readonly RawCheckerViews[]): readonly RawDiagnosticCoverage[] | null {
  if (diagnostics.length === 0) return [];
  const groups = directBackingRows(scope);
  if (groups === null) return null;
  const source = (node: Node): RawNodeRef => {
    const id = scope.ownNodes.get(node);
    if (id === undefined) return throwInvariant(invariant("A backed obligation must name its authenticated local syntax."));
    return { module: scope.module, node: id };
  };
  const endpoint = (evidence: ResolvedCheckedComponentEvidence): RawComponentId | undefined => {
    if (!admit(scope, "edges")) return undefined;
    const { node, kind } = evidence.root;
    const occurrence = source(node);
    let captured: RawTypeId | null | undefined;
    if (kind === "annotation") captured = capturedSourceAt(scope, annotations, occurrence.node, row => row.node)?.type;
    else {
      const read = capturedSourceAt(scope, views, occurrence.node, row => row.node.node)?.read;
      if (read?.kind === "available") captured = read.value;
    }
    if (captured == null || !admit(scope, "edges")) return undefined;
    const entry = scope.tables.types[captured];
    if (entry?.form.kind !== "available") return undefined;
    const actual = sourceType(scope, { kind: kind === "annotation" ? "annotation" : "expression", node });
    return actual?.type === evidence.type && actual.causes.length === 0 ? entry.component : undefined;
  };
  const rows: RawDiagnosticCoverage[] = [];
  for (let index = 0; index < diagnostics.length; index += 1) {
    const root = { module: scope.module, index };
    const group = groups.get(index);
    if (group === undefined || group === null) { rows.push({ kind: "unavailable", root }); continue; }
    if ("kind" in group) {
      const writeSite = checkedWriteSite(scope, group, group.source, group.destination);
      if (scope.meter.refusal !== null) return null;
      if (writeSite === null) { rows.push({ kind: "unavailable", root }); continue; }
      if (!admit(scope, "facts")) return null;
      rows.push({ kind: "unavailable", root, purpose: checkedWritePurpose(scope, writeSite) });
      continue;
    }
    const obligations: RawConstraint[] = [];
    let writeSite: Node | null | undefined;
    let complete = true;
    for (const edge of group) {
      if (!admit(scope, "facts")) return null;
      const [leftEvidence, rightEvidence] = backingEndpoints(edge);
      if (writeSite !== null) {
        const site = checkedWriteSite(scope, edge, leftEvidence, rightEvidence);
        writeSite = writeSite === undefined || writeSite === site ? site : null;
      }
      if (!complete) continue;
      const left = endpoint(leftEvidence);
      if (left === undefined) { complete = false; continue; }
      const right = endpoint(rightEvidence);
      if (right === undefined) { complete = false; continue; }
      const context = { diagnostic: root, root, site: source(edge.site), application: null };
      switch (edge.kind) {
        case "operator": obligations.push({ ...context, kind: "operator", operation: source(edge.operation), left, right }); break;
        case "index": obligations.push({ ...context, kind: "index", access: source(edge.access), receiver: left, index: right }); break;
        case "write-fit": obligations.push({ ...context, kind: "write-fit", source: left, destination: right }); break;
      }
    }
    if (scope.meter.refusal !== null) return null;
    let purpose: RawWriteSite | undefined;
    if (writeSite != null) {
      if (!complete && !admit(scope, "facts")) return null;
      purpose = checkedWritePurpose(scope, writeSite);
    }
    if (complete) rows.push({ kind: "complete", root, obligations, purpose: purpose ?? { kind: "other" } });
    else rows.push(purpose === undefined ? { kind: "unavailable", root } : { kind: "unavailable", root, purpose });
  }
  return rows;
}

function checkedWritePurpose(scope: CaptureScope, writeSite: Node): RawWriteSite {
  const node = scope.ownNodes.get(writeSite);
  if (node === undefined) return throwInvariant(invariant("A rejected write must belong to its checked module."));
  return scope.checked.ast.kindName(writeSite) === "KindReturnStatement" ? { kind: "return", statement: node }
    : { kind: "initializer", expression: node };
}

function checkedWriteSite(scope: CaptureScope, edge: ResolvedCheckerBackingConstraint,
  value: ResolvedCheckedComponentEvidence, destination: ResolvedCheckedComponentEvidence): Node | null {
  if (edge.kind !== "write-fit" || value.root.kind !== "value" || destination.root.kind !== "annotation"
    || edge.site !== value.root.node || !admit(scope, "edges")) return null;
  const ast = scope.checked.ast;
  const statement = ast.parent(edge.site);
  if (statement === undefined || !admit(scope, "edges")) return null;
  const kind = ast.kindName(statement);
  if (kind === "KindReturnStatement") return ast.as.AsReturnStatement(statement)?.Expression === edge.site
    && authoredReturnAnnotation(scope, statement) === destination.root.node ? statement : null;
  const declaration = kind === "KindVariableDeclaration" ? ast.as.AsVariableDeclaration(statement)
    : kind === "KindParameter" ? ast.as.AsParameterDeclaration(statement)
    : kind === "KindPropertyDeclaration" ? ast.as.AsPropertyDeclaration(statement) : undefined;
  return declaration?.Initializer === edge.site && declaration.Type === destination.root.node ? edge.site : null;
}

function tupleLiteralElementAnnotation(scope: CaptureScope, parent: Node, operand: Node): Node | undefined {
  const contexts = scope.tables.tupleContexts;
  if (contexts === null || !admit(scope, "edges")) return undefined;
  const context = contexts.get(parent);
  if (context?.kind !== "contextual-tuple") return undefined;
  const ast = scope.checked.ast;
  const elements = ast.as.AsArrayLiteralExpression(parent)?.Elements?.Nodes;
  const written = tupleSyntax(scope, context.syntax) ?? tupleLayoutOf(scope, context.original, context.syntax);
  if (scope.meter.refusal !== null || !admit(scope, "edges")) return undefined;
  const native = scope.shape.getTupleInfo(context.original);
  if (elements === undefined || written === undefined || native === undefined
    || elements.length !== written.elements.length || elements.length !== native.elements.length
    || written.readonly !== native.readonly) return undefined;
  while (context.nextElement < elements.length) {
    if (!admit(scope, "edges")) return undefined;
    const ordinal = context.nextElement;
    const element = elements[ordinal];
    const kind = ast.kindName(element);
    if (element === undefined || kind === "KindSpreadElement" || kind === "KindOmittedExpression") return undefined;
    context.nextElement += 1;
    if (element !== operand) continue;
    const annotation = aliasSlotAnnotation(scope, written, written.elements[ordinal]);
    const slot = native.elements[ordinal];
    if (annotation === undefined || slot?.elementKind !== "required") return undefined;
    const original = sourceType(scope, { kind: "annotation", node: annotation });
    return original?.type === slot.type && original.causes.length === 0 ? annotation : undefined;
  }
  return undefined;
}

function writtenAssertion(scope: CaptureScope, node: Node) {
  const ast = scope.checked.ast;
  const kind = ast.kindName(node);
  if ((kind !== "KindAsExpression" && kind !== "KindTypeAssertionExpression") || !admit(scope, "edges")) return undefined;
  return kind === "KindAsExpression" ? ast.as.AsAsExpression(node) : ast.as.AsTypeAssertion(node);
}

function isTupleContextWrapper(scope: CaptureScope, node: Node): boolean {
  const ast = scope.checked.ast;
  const kind = ast.kindName(node);
  return kind === "KindParenthesizedExpression"
    || (kind === "KindAsExpression" || kind === "KindTypeAssertionExpression") && ast.isConstAssertion(node);
}

function tupleContextOperand(scope: CaptureScope, wrapper: Node): Node | undefined {
  const ast = scope.checked.ast;
  return ast.kindName(wrapper) === "KindParenthesizedExpression"
    ? admit(scope, "edges") ? ast.as.AsParenthesizedExpression(wrapper)?.Expression : undefined
    : writtenAssertion(scope, wrapper)?.Expression;
}

function contextualLiteralAnnotation(scope: CaptureScope, node: Node, parent: Node, role: "tuple" | "container"): Node | undefined {
  const ast = scope.checked.ast;
  let operand = node;
  let owner: Node | undefined = parent;
  while (owner !== undefined) {
    if (role === "tuple" ? isTupleContextWrapper(scope, owner) : ast.kindName(owner) === "KindParenthesizedExpression") {
      if (tupleContextOperand(scope, owner) !== operand) return undefined;
    } else break;
    operand = owner;
    owner = ast.parent(owner);
  }
  if (owner === undefined) return undefined;
  if (role === "tuple") {
    if (ast.kindName(owner) === "KindArrayLiteralExpression") return tupleLiteralElementAnnotation(scope, owner, operand);
    const assertion = writtenAssertion(scope, owner);
    if (assertion !== undefined) return assertion.Expression === operand ? assertion.Type : undefined;
  }
  if (ast.kindName(owner) === "KindVariableDeclaration" && ast.as.AsVariableDeclaration(owner)?.Initializer === operand)
    return ast.typeNode(owner);
  if (role === "container" && scope.rootAssignmentAnnotations !== null && ast.kindName(owner) === "KindBinaryExpression") {
    if (!admit(scope, "edges") || ast.as.AsBinaryExpression(owner)?.Right !== operand) return undefined;
    return scope.rootAssignmentAnnotations.get(owner);
  }
  if (ast.kindName(owner) === "KindReturnStatement" && ast.as.AsReturnStatement(owner)?.Expression === operand)
    return authoredReturnAnnotation(scope, owner);
  return undefined;
}

function authoredReturnAnnotation(scope: CaptureScope, statement: Node): Node | undefined {
  const ast = scope.checked.ast;
  for (let enclosed: Node | undefined = statement; enclosed !== undefined;) {
    if (!admit(scope, "edges")) return undefined;
    const containing = ast.parent(enclosed);
    if (containing === undefined) break;
    const kind = ast.kindName(containing);
    if (kind === "KindFunctionDeclaration" || kind === "KindFunctionExpression" || kind === "KindArrowFunction"
      || kind === "KindMethodDeclaration" || kind === "KindGetAccessor" || kind === "KindSetAccessor" || kind === "KindConstructor") {
      return ast.body(containing) === enclosed ? ast.typeNode(containing) : undefined;
    }
    enclosed = containing;
  }
  return undefined;
}

function unparenthesizedTupleValue(scope: CaptureScope, source: Node): Node | undefined {
  const ast = scope.checked.ast;
  let expression = source;
  while (ast.kindName(expression) === "KindParenthesizedExpression") {
    if (!admit(scope, "edges")) return undefined;
    const enclosed = ast.as.AsParenthesizedExpression(expression)?.Expression;
    if (enclosed === undefined) return undefined;
    expression = enclosed;
  }
  return expression;
}

function tupleLiteralExpression(scope: CaptureScope, source: Node): Node | undefined {
  const expression = unparenthesizedTupleValue(scope, source);
  return expression !== undefined && scope.checked.ast.kindName(expression) === "KindArrayLiteralExpression" ? expression : undefined;
}

function retainTupleContext<Association extends TupleContextAssociation>(scope: CaptureScope, node: Node, selected: Association): Association | null {
  if (!admit(scope, "facts", scope.tables.tupleContexts === null ? 2 : 1)) return null;
  (scope.tables.tupleContexts ??= new Map()).set(node, selected);
  return selected;
}

function retainLiteralArgumentContext(scope: CaptureScope, argument: Node, type: Type, annotation: Node): boolean {
  if (!admit(scope, "facts", scope.tables.literalArgumentContexts === null ? 3 : 2)) return false;
  (scope.tables.literalArgumentContexts ??= new Map()).set(argument, { type, annotation });
  return true;
}

function contextualTupleSyntax(scope: CaptureScope, node: Node, original: Type, expression: Node | undefined,
  syntax: Node | undefined): ContextualTupleUse | Node | null {
  if (syntax === undefined) return null;
  if (expression !== undefined) {
    if (!admit(scope, "facts")) return null;
    return retainTupleContext(scope, node, { kind: "contextual-tuple", expression, syntax, original, nextElement: 0 });
  }
  if (isTupleContextWrapper(scope, node)) {
    if (!admit(scope, "facts") || retainTupleContext(scope, node, { kind: "contextual-tuple-syntax", syntax, original }) === null) return null;
  }
  return syntax;
}

function contextualTupleEvidence(scope: CaptureScope, node: Node, parent: Node | undefined,
  contextual: ResolvedSourceTypeInfo | undefined): ContextualTupleUse | Node | null {
  if (contextual === undefined || contextual.causes.length !== 0 || !scope.shape.isTuple(contextual.type)) return null;
  const ast = scope.checked.ast;
  const kind = ast.kindName(node);
  const mayConstruct = kind === "KindArrayLiteralExpression" || kind === "KindParenthesizedExpression";
  const chain = scope.tables.tupleContexts;
  if (chain !== null && parent !== undefined && isTupleContextWrapper(scope, parent)) {
    const inherited = tupleContextOperand(scope, parent) === node ? chain.get(parent) : undefined;
    if (scope.meter.refusal !== null) return null;
    if (inherited !== undefined) {
      if (inherited.original !== contextual.type) return null;
      if (inherited.kind === "contextual-tuple") return retainTupleContext(scope, node, inherited);
      const expression = mayConstruct ? tupleLiteralExpression(scope, node) : undefined;
      if (scope.meter.refusal !== null) return null;
      const syntax = expression === undefined ? inherited.syntax : tupleAnnotationOf(scope, contextual.type, inherited.syntax);
      if (scope.meter.refusal !== null) return null;
      return contextualTupleSyntax(scope, node, contextual.type, syntax === undefined ? undefined : expression, syntax ?? inherited.syntax);
    }
  }
  const expression = mayConstruct ? tupleLiteralExpression(scope, node) : undefined;
  if (scope.meter.refusal !== null) return null;
  const contexts = scope.tables.literalArgumentContexts;
  if (contexts !== null && !admit(scope, "edges")) return null;
  const formal = contexts?.get(node);
  if (formal !== undefined && formal.type !== contextual.type) return null;
  const supplied = formal?.annotation ?? contextual.typeSource;
  if (expression === undefined && supplied !== undefined) return contextualTupleSyntax(scope, node, contextual.type, undefined, supplied);
  const annotation = formal?.annotation ?? (parent === undefined ? undefined : contextualLiteralAnnotation(scope, node, parent, "tuple"));
  const syntax = tupleAnnotationOf(scope, contextual.type, annotation);
  if (scope.meter.refusal !== null) return null;
  return contextualTupleSyntax(scope, node, contextual.type, syntax === undefined ? undefined : expression, syntax ?? supplied);
}

function retainTupleLiteral(scope: CaptureScope, source: Node, expression: Node, original: Type): LiteralTupleUse | null {
  const reads = scope.tables.tupleLiteralReads;
  if (reads !== null && !admit(scope, "edges")) return null;
  const existing = reads?.get(source);
  if (existing !== undefined) {
    if (existing.expression !== expression || existing.original !== original)
      return throwInvariant(invariant("A tuple literal read must retain its actual expression and native type."));
    return existing;
  }
  if (!admit(scope, "facts", reads === null ? 3 : 2)) return null;
  const read: LiteralTupleUse = { kind: "literal-tuple", expression, original };
  (scope.tables.tupleLiteralReads ??= new Map()).set(source, read);
  return read;
}

function tupleLiteralRead(scope: CaptureScope, source: Node, original: Type, parent?: Node): LiteralTupleUse | null {
  const reads = scope.tables.tupleLiteralReads;
  if (reads === null || !admit(scope, "edges")) return null;
  const direct = reads.get(source);
  if (direct !== undefined) return direct.original === original ? direct : null;
  if (parent === undefined || !isTupleContextWrapper(scope, parent) || tupleContextOperand(scope, parent) !== source) return null;
  const inherited = reads.get(parent);
  if (inherited === undefined || inherited.original !== original || !admit(scope, "facts")) return null;
  reads.set(source, inherited);
  return inherited;
}

function authoredSpreadTupleUse(scope: CaptureScope, source: Node, original: Type, parent: Node | undefined): LiteralTupleUse | null {
  if (parent === undefined) return null;
  const ast = scope.checked.ast;
  if (ast.kindName(parent) !== "KindSpreadElement" || !admit(scope, "edges")
    || ast.as.AsSpreadElement(parent)?.Expression !== source) return null;
  const expression = tupleLiteralExpression(scope, source);
  return expression === undefined ? null : retainTupleLiteral(scope, source, expression, original);
}

function contextualContainerAnnotation(scope: CaptureScope, node: Node, parent: Node, contextual: ResolvedSourceTypeInfo,
  kind: "KindObjectLiteralExpression" | "KindArrayLiteralExpression"): Node | null {
  const contexts = scope.tables.literalArgumentContexts;
  if (contexts !== null && kind === "KindArrayLiteralExpression" && scope.shape.isUnion(contextual.type)) {
    if (!admit(scope, "edges")) return null;
    const formal = contexts.get(node);
    if (formal !== undefined) return formal.type === contextual.type ? formal.annotation : null;
  }
  const annotation = contextualLiteralAnnotation(scope, node, parent, "container");
  if (annotation === undefined) return null;
  const written = sourceType(scope, { kind: "annotation", node: annotation });
  if (written?.type !== contextual.type || written.causes.length !== 0) return null;
  if (kind === "KindObjectLiteralExpression" || scope.shape.isUnion(contextual.type)) return annotation;
  const array = scope.shape.acquireNativeArrayType(contextual.type, nativeCaptureAdmission(scope));
  if (array.kind === "refused" && array.stop !== scope.meter.refusal)
    return throwInvariant(invariant("A native array context must retain its actual first capture refusal."));
  return array.kind === "complete" ? annotation : null;
}

function declaredNumericOrUnion(scope: CaptureScope, type: Type): boolean {
  return scope.sourcePrimitiveFacts && (scope.shape.isUnion(type) && !scope.shape.isBooleanLike(type)
    || scope.shape.isNumberLike(type) || scope.shape.isBigIntLike(type));
}

function declaredReadOrigin(scope: CaptureScope, type: Type, annotation: Node): DeclaredRead | null {
  const original = sourceType(scope, { kind: "annotation", node: annotation });
  if (original === undefined || original.causes.length !== 0) return null;
  if (original.type === type) return annotation;
  if (!scope.sourcePrimitiveFacts || !scope.shape.isUnion(original.type) || !admit(scope, "edges")) return null;
  const written = unparenthesizedType(scope, annotation);
  if (written === undefined) return null;
  const arms = authoredCompoundArms(scope, original.type, written, "direct", () => scope.shape.getUnionOrIntersectionTypes(original.type));
  if (arms === null || !admit(scope, "edges")) return null;
  if (!scope.shape.isUnion(type)) return arms.sources.get(type) ?? null;
  const subset = scope.shape.getUnionOrIntersectionTypes(type);
  for (let index = 0; index < subset.length; index++) {
    if (!admit(scope, "edges")) return null;
    const member = subset[index];
    if (member === undefined || !arms.sources.has(member)) return null;
  }
  return arms;
}

function declaredTypeRead(scope: CaptureScope, type: Type, declaration: Node | undefined): DeclaredRead | null {
  if (declaration === undefined) return null;
  const ast = scope.checked.ast;
  const kind = ast.kindName(declaration);
  if (kind !== "KindParameter" && kind !== "KindVariableDeclaration") return null;
  if (!admit(scope, "edges")) return null;
  const writtenType = ast.typeNode(declaration);
  if (writtenType === undefined) return null;
  const annotation = noInferSource(scope, writtenType, type) ?? writtenType;
  if (scope.meter.refusal !== null) return null;
  if (declaredNumericOrUnion(scope, type)) return declaredReadOrigin(scope, type, annotation);
  let tuple = tupleSyntax(scope, annotation) !== undefined;
  if (!tuple && scope.shape.isTuple(type) && ast.kindName(annotation) === "KindTypeReference")
    return tupleAnnotationOf(scope, type, annotation) ?? null;
  let arrayCandidate = false;
  let fixedCandidate = false;
  if (!tuple) {
    const element = writtenBracketedElement(scope, annotation);
    arrayCandidate = element !== undefined;
    tuple = element !== undefined && tupleSyntax(scope, element) !== undefined;
  }
  if (!tuple) {
    const written = writtenApplication(scope, unparenthesizedType(scope, annotation));
    arrayCandidate ||= written?.arguments.length === 1;
    if (scope.registeredFixedArrayTypes && written?.arguments.length === 2 && admit(scope, "edges")) {
      const marker = scope.checked.sourceFacts.getFact(annotation, sourceMarkerFactKey);
      fixedCandidate = marker?.kind === "type-marker" && marker.marker === "fixed-array";
    }
    for (let index = 0; index < (written?.arguments.length ?? 0); ++index) {
      if (!admit(scope, "edges")) return null;
      const argument = written?.arguments[index];
      if (argument !== undefined && tupleSyntax(scope, argument) !== undefined) { tuple = true; break; }
    }
  }
  if (scope.meter.refusal !== null) return null;
  if (!tuple && !fixedCandidate) {
    if (!scope.sourcePrimitiveFacts || !arrayCandidate && ast.kindName(annotation) !== "KindUnionType"
      && ast.kindName(annotation) !== "KindTypeReference") return null;
    const array = scope.shape.acquireNativeArrayType(type, nativeCaptureAdmission(scope));
    if (array.kind === "refused" && array.stop !== scope.meter.refusal)
      return throwInvariant(invariant("An array declaration read must retain its actual first capture refusal."));
    if (array.kind !== "complete") return null;
  }
  return declaredReadOrigin(scope, type, annotation);
}

function isDeclaredTypeRead(scope: CaptureScope, node: Node | undefined, answer: ResolvedSourceTypeInfo): boolean {
  return node !== undefined && answer.causes.length === 0 && scope.checked.ast.kindName(node) === "KindIdentifier"
    && (scope.shape.isTuple(answer.type) || scope.shape.isTypeReference(answer.type) || declaredNumericOrUnion(scope, answer.type));
}

function symbolTypeRead(scope: CaptureScope, type: Type, symbol: CheckerSymbol, binding: Node | null): TupleBindingRead | DeclaredRead | null {
  const owner = scope.checker.getSymbolValueDeclaration(symbol);
  if (binding !== null && binding !== owner) return null;
  const ast = scope.checked.ast;
  if (owner === undefined || ast.kindName(owner) !== "KindBindingElement" || !scope.shape.isTuple(type))
    return binding === null ? declaredTypeRead(scope, type, owner) : null;
  if (!admit(scope, "edges")) return null;
  const pattern = ast.parent(owner);
  const name = ast.name(owner);
  if (pattern === undefined || ast.kindName(pattern) !== "KindArrayBindingPattern" || name === undefined
    || ast.kindName(name) !== "KindIdentifier" || scope.checker.getSymbolAtLocation(name) !== symbol) return null;
  return tupleBindingSource(scope, owner, pattern, type, "value");
}

function valueTupleRead(scope: CaptureScope, node: Node | undefined, answer: ResolvedSourceTypeInfo | undefined): TupleValueRead | null {
  if (node === undefined || answer === undefined || answer.causes.length !== 0) return null;
  const ast = scope.checked.ast;
  if (scope.shape.isTuple(answer.type)) {
    while (ast.kindName(node) === "KindConditionalExpression") {
      if (!admit(scope, "edges")) return null;
      const conditional = ast.as.AsConditionalExpression(node);
      if (conditional === undefined) return null;
      const whenTrue = conditional.WhenTrue;
      if (whenTrue === undefined) return null;
      const first = sourceType(scope, { kind: "expression", node: whenTrue });
      if (first?.type !== answer.type || first.causes.length !== 0 || !admit(scope, "edges")) return null;
      const second = sourceType(scope, { kind: "expression", node: conditional.WhenFalse });
      if (second?.type !== answer.type || second.causes.length !== 0) return null;
      node = unparenthesizedTupleValue(scope, whenTrue);
      if (node === undefined) return null;
    }
    if (ast.kindName(node) === "KindCallExpression") return callTupleRead(scope, node, answer.type);
    const assertion = writtenAssertion(scope, node);
    if (assertion !== undefined) {
      if (!ast.isConstAssertion(node)) return tupleAnnotationOf(scope, answer.type, assertion.Type) ?? null;
      const known = tupleLiteralRead(scope, node, answer.type);
      if (known !== null) return known;
      if (!admit(scope, "edges")) return null;
      const expression = assertion.Expression;
      if (expression === undefined) return null;
      const literal = tupleLiteralExpression(scope, expression);
      if (literal === undefined) return null;
      const operand = sourceType(scope, { kind: "expression", node: expression });
      if (operand?.type !== answer.type || operand.causes.length !== 0 || !admit(scope, "edges")) return null;
      const target = assertion.Type;
      if (target === undefined) return null;
      const annotation = sourceType(scope, { kind: "annotation", node: target });
      if (annotation?.type !== answer.type || annotation.causes.length !== 0) return null;
      return retainTupleLiteral(scope, node, literal, answer.type);
    }
  }
  if (!isDeclaredTypeRead(scope, node, answer)) return null;
  const symbol = scope.checker.getSymbolAtLocation(node);
  return symbol !== undefined && admit(scope, "edges")
    ? symbolTypeRead(scope, answer.type, symbol, null) : null;
}

function selectedTupleRead(scope: CaptureScope, call: ResolvedSourceCallInfo): SignatureTupleRead | null {
  if (call.kind !== "applicable" || call.optionalChain || call.selection.diagnostics.length !== 0) return null;
  const { application } = call.selection;
  const { signature, instantiatedSignature, signatureShape } = application;
  const declaration = signatureShape.declaration;
  if (application.invocation !== call.call || application.kind !== "call" || signatureShape.composite !== undefined
    || declaration === undefined || signature.declaration !== declaration
    || instantiatedSignature !== signature && instantiatedSignature.target !== signature || !admit(scope, "edges")) return null;
  const annotation = scope.checked.ast.typeNode(declaration);
  if (annotation === undefined || tupleSyntax(scope, annotation) === undefined) return null;
  const original = sourceType(scope, { kind: "signature-return", signature });
  if (original === undefined || original.causes.length !== 0 || original.typeSource === undefined
    || original.typeSource !== annotation && original.typeSource !== unparenthesizedType(scope, annotation)) return null;
  const applied = instantiatedSignature === signature ? original : sourceType(scope, { kind: "signature-return", signature: instantiatedSignature });
  if (applied?.type !== call.resultType || applied.causes.length !== 0 || scope.meter.refusal !== null) return null;
  if (original.type === applied.type) return annotation;
  if (instantiatedSignature === signature || instantiatedSignature.declaration !== declaration
    || instantiatedSignature.mapper === undefined || instantiatedSignature.composite !== undefined
    || application.signatureTypeArguments.length === 0 || !scope.shape.isTuple(original.type)
    || !scope.shape.isTuple(applied.type) || !admit(scope, "edges", 2)) return null;
  const target = scope.shape.getTypeReferenceTarget(original.type);
  return target !== undefined && target === scope.shape.getTypeReferenceTarget(applied.type) && admit(scope, "facts")
    ? { kind: "projected-operand", role: "applied-tuple-result", type: applied.type, original: original.type } : null;
}

function callTupleRead(scope: CaptureScope, node: Node, type: Type): SignatureTupleRead | null {
  if (!admit(scope, "edges")) return null;
  const known = scope.tables.callReads?.get(node);
  if (known !== undefined) return known.call.kind === "applicable" && known.call.resultType === type &&
    (known.read === null || "Kind" in known.read || known.read.kind !== "selected-method-result") ? known.read : null;
  const call = acquireCallEvidence(scope, node);
  if (call === null) return null;
  let read: CallRead["read"] = selectedTupleRead(scope, call);
  let interfaceBinding: PreparedInterfaceCall | null = null;
  if (scope.meter.refusal !== null) return null;
  if (call.kind === "applicable" && call.resultType === type && call.selection.interfaceApplication.kind === "selected-interface") {
    if (!admit(scope, "edges")) return null;
    const ast = scope.checked.ast;
    const callee = ast.as.AsCallExpression(node)?.Expression;
    if (callee !== undefined) {
      interfaceBinding = prepareInterfaceCall(scope, call.selection, node, callee);
      if (read === null && interfaceBinding !== null) read = selectedMethodResult(scope, call, type, interfaceBinding);
    }
    if (scope.meter.refusal !== null) return null;
  }
  if (!admit(scope, "facts", scope.tables.callReads === null ? 3 : 2)) return null;
  (scope.tables.callReads ??= new Map()).set(node, { call, read, interfaceBinding, construction: null });
  return call.kind === "applicable" && call.resultType === type
    && (read === null || "Kind" in read || read.kind !== "selected-method-result") ? read : null;
}

function verifyInterfaceCallAccess(scope: CaptureScope, selection: SelectedCall, receipt: NativeInterfaceSelection,
  invocation: Node, callee: Node, declaration: Node): void {
  const ast = scope.checked.ast;
  const { application, calleeAccess: access } = selection;
  if (application.invocation !== invocation || application.signature.declaration !== declaration || callee !== application.callee.expression ||
    ast.parent(declaration) !== receipt.fragment || receipt.memberSignature !== application.signature ||
    scope.checker.getSignatureFromDeclaration(declaration) !== receipt.declarationSignature)
    return throwInvariant(invariant("A selected interface call must retain its actual declaring fragment, access and receiver."));
  if (application.receiver !== undefined) {
    const receiver = access?.kind === "property" ? ast.as.AsPropertyAccessExpression(callee)?.Expression
      : ast.as.AsElementAccessExpression(callee)?.Expression;
    if (access === undefined || access.expression !== callee || receiver !== application.receiver.expression ||
      access.receiver !== application.receiver || ast.kindName(declaration) === "KindMethodSignature" &&
      access.selectedDeclaration !== declaration && access.declaration !== declaration)
      return throwInvariant(invariant("A selected interface call must retain its actual declaring fragment, access and receiver."));
  }
}

function visitInterfaceCallBindings(scope: CaptureScope, receipt: NativeInterfaceSelection,
  visit: (role: "outer" | "local", declaration: Node, parameter: Type, argument: Type) => boolean): TypeInterfaceApplication | null {
  const declaring = readInterfaceApplication(scope, receipt.application, receipt.target);
  if (declaring == null || !admit(scope, "edges")) return null;
  const fragments = scope.tables.interfaceCapture.declarations?.get(receipt.target);
  const local = scope.checked.ast.typeParameters(receipt.fragment);
  if (fragments === undefined || receipt.typeArguments.length !== declaring.arguments.length)
    return throwInvariant(invariant("A selected method result requires the complete declaring interface application."));
  let owned = false;
  for (let index = 0; index < fragments.length; ++index) {
    if (!admit(scope, "edges")) return null;
    if (fragments[index] === receipt.fragment) { owned = true; break; }
  }
  if (!owned) return throwInvariant(invariant("A selected method result requires its actual declaring fragment in the target inventory."));
  let localIndex = 0;
  for (let index = 0; index < receipt.typeArguments.length; ++index) {
    if (!admit(scope, "edges")) return null;
    const row = receipt.typeArguments[index];
    const actual = declaring.arguments[index];
    if (row === undefined || actual === undefined)
      return throwInvariant(invariant("A selected method result requires its actual ordered lexical bindings."));
    const { scope: role, declaration, typeParameter, argument } = row;
    if (role !== actual.scope || typeParameter !== actual.parameter || argument !== actual.argument ||
      role === "local" && declaration !== local[localIndex++])
      return throwInvariant(invariant("A selected method result requires its actual ordered lexical bindings."));
    if (!visit(role, declaration, typeParameter, argument)) return null;
  }
  if (localIndex !== local.length)
    return throwInvariant(invariant("A selected method result requires every original local binder."));
  return declaring;
}

function prepareInterfaceCall(scope: CaptureScope, selection: SelectedCall, invocation: Node, callee: Node): PreparedInterfaceCall | null {
  const { application, interfaceApplication: receipt } = selection;
  if (application.kind !== "call" || receipt.kind !== "selected-interface") return null;
  if (!admit(scope, "edges", 2) || !admit(scope, "facts", 2)) return null;
  const declaration = application.signatureShape.declaration;
  const kind = scope.checked.ast.kindName(declaration);
  if (declaration === undefined || kind !== "KindMethodSignature" && kind !== "KindCallSignature")
    return throwInvariant(invariant("A selected interface call must retain its actual member declaration."));
  verifyInterfaceCallAccess(scope, selection, receipt, invocation, callee, declaration);
  const rows: NativeInterfaceSelection["typeArguments"][number][] = [];
  const declaring = visitInterfaceCallBindings(scope, receipt, (role, parameter, typeParameter, argument) => {
    if (!admit(scope, "facts")) return false;
    rows.push({ scope: role, declaration: parameter, typeParameter, argument });
    return true;
  });
  return declaring === null ? null : { fragment: receipt.fragment, declarationSignature: receipt.declarationSignature,
    application: declaring, rows, self: application.signatureShape.receiver === undefined ? receipt.self : undefined };
}

function selectedMethodResult(scope: CaptureScope, call: ResolvedSourceCallInfo, type: Type,
  interfaceBinding: PreparedInterfaceCall): SelectedMethodResult | null {
  if (call.kind !== "applicable" || call.optionalChain || call.selection.diagnostics.length !== 0
    || call.resultType !== type || !admit(scope, "edges")) return null;
  const selection = call.selection;
  const { application, calleeAccess } = selection;
  const { declarationSignature, rows } = interfaceBinding;
  const declaration = application.signatureShape.declaration;
  const ast = scope.checked.ast;
  if (application.kind !== "call" || application.signatureShape.composite !== undefined ||
    ast.kindName(declaration) !== "KindMethodSignature" || declaration === undefined ||
    calleeAccess === undefined || application.receiver === undefined) return null;
  const annotation = ast.typeNode(declaration);
  const element = annotation === undefined ? undefined : writtenBracketedElement(scope, annotation);
  if (annotation === undefined || element === undefined && !scope.shape.isTuple(type) || !admit(scope, "edges")) return null;
  const name = parameterReferenceName(scope, element ?? annotation);
  if (name === undefined || !admit(scope, "edges")) return null;
  const original = sourceType(scope, { kind: "signature-return", signature: declarationSignature });
  if (original === undefined || original.causes.length !== 0 || original.typeSource !== annotation) return null;
  const written = sourceType(scope, { kind: "annotation", node: annotation });
  if (written?.type !== original.type || written.causes.length !== 0) return null;
  const template = element === undefined ? null : readInterfaceApplication(scope, original.type) ?? null;
  if (element !== undefined && (template == null || template.nativeArrayReadonly === null
    || template.arguments.length !== 1 || !admit(scope, "edges"))) return null;
  const input = template?.arguments[0];
  if (template !== null && (input?.scope !== "local" || !admit(scope, "edges"))) return null;
  const parameter = input?.argument ?? original.type;
  const binder = element === undefined ? written : sourceType(scope, { kind: "annotation", node: element });
  if (binder?.type !== parameter || binder.causes.length !== 0 ||
    scope.checker.getSymbolAtLocation(name) !== scope.checker.getTypeSymbol(parameter)) return null;
  let selected: Type | undefined;
  for (let index = 0; index < rows.length; index += 1) {
    if (!admit(scope, "edges")) return null;
    const row = rows[index];
    if (row?.typeParameter === parameter) { selected = row.argument; break; }
  }
  if (selected === undefined || !scope.shape.isTuple(selected)) return null;
  if (template === null) {
    if (selected !== type) return throwInvariant(invariant("A direct method result must retain its selected declaring binder."));
    const answer = sourceType(scope, { kind: "signature-return", signature: application.instantiatedSignature });
    if (answer?.type !== type || answer.causes.length !== 0)
      return scope.meter.refusal === null
        ? throwInvariant(invariant("A selected method result must match its actual completed signature return.")) : null;
    const invocation = requiredCallReference(scope, application.invocation);
    if (invocation === null) return null;
    const occurrence = requiredCallReference(scope, calleeAccess.expression);
    if (occurrence === null || !admit(scope, "facts", 2)) return null;
    return { kind: "selected-method-result", carrier: "direct-tuple", selection, declarationSignature, access: calleeAccess, type,
      tuple: { kind: "projected-operand", role: "selected-method-direct-tuple", type, invocation, callee: occurrence }, memberAtCall: null };
  }
  const array = readInterfaceApplication(scope, type, template.target);
  if (scope.meter.refusal !== null) return null;
  if (array == null || array.nativeArrayReadonly !== template.nativeArrayReadonly || array.arguments.length !== 1)
    return throwInvariant(invariant("A selected method result must retain its actual native array target."));
  if (!admit(scope, "edges")) return null;
  const output = array.arguments[0];
  if (output === undefined)
    return throwInvariant(invariant("A selected method result must retain its actual array element slot."));
  const { scope: role, parameter: selectedParameter, argument } = output;
  if (role !== "local" || selectedParameter !== input?.parameter || argument !== selected)
    return throwInvariant(invariant("A selected method array element must be its actual declaring binder application."));
  const answer = sourceType(scope, { kind: "signature-return", signature: application.instantiatedSignature });
  if (answer?.type !== type || answer.causes.length !== 0)
    return scope.meter.refusal === null
      ? throwInvariant(invariant("A selected method result must match its actual completed signature return.")) : null;
  if (!admit(scope, "facts", 3)) return null;
  const slot = { scope: role, parameter: selectedParameter, argument };
  return { kind: "selected-method-result", carrier: "array", selection, declarationSignature, access: calleeAccess, type, array, slot,
    tuple: { kind: "projected-operand", role: "selected-method-tuple", type: slot.argument }, memberAtCall: null };
}

function methodCallRead(scope: CaptureScope, node: Node, type: Type): CallRead | null {
  const ast = scope.checked.ast;
  if (ast.kindName(node) !== "KindCallExpression" || !scope.shape.isTypeReference(type) || !admit(scope, "edges")) return null;
  const known = scope.tables.callReads?.get(node);
  if (known !== undefined) return known;
  const callee = ast.as.AsCallExpression(node)?.Expression;
  const kind = ast.kindName(callee);
  if (callee === undefined || kind !== "KindPropertyAccessExpression" && kind !== "KindElementAccessExpression") return null;
  const call = acquireCallEvidence(scope, node);
  if (call === null) return null;
  const interfaceBinding = call.kind === "applicable" ? prepareInterfaceCall(scope, call.selection, node, callee) : null;
  const read = interfaceBinding === null ? null : selectedMethodResult(scope, call, type, interfaceBinding);
  if (!admit(scope, "facts", scope.tables.callReads === null ? 3 : 2)) return null;
  const completed: CallRead = { call, read, interfaceBinding, construction: null };
  (scope.tables.callReads ??= new Map()).set(node, completed);
  return completed;
}

function preparedMethodResult(prepared: CallRead | null, type: Type): SelectedMethodResult | null {
  const read = prepared?.read;
  if (read === undefined || read === null || "Kind" in read || read.kind !== "selected-method-result") return null;
  if (read.type !== type)
    return throwInvariant(invariant("A chained member must retain its own checked invocation result."));
  return read;
}

function constructCallRead(scope: CaptureScope, node: Node, type: Type): CallRead | null {
  if (!scope.sourcePrimitiveFacts || scope.checked.ast.kindName(node) !== "KindNewExpression"
    || !scope.shape.isTypeReference(type) || !admit(scope, "edges")) return null;
  const known = scope.tables.callReads?.get(node);
  if (known !== undefined) {
    if (known.construction !== null && (known.call.kind !== "applicable" || known.call.resultType !== type))
      return throwInvariant(invariant("A constructed receiver must retain its own selected expression type."));
    return known;
  }
  const call = acquireCallEvidence(scope, node);
  if (call === null) return null;
  const construction = call.kind === "applicable" && call.resultType === type ? constructBindingUse(scope, call.selection, type) : null;
  if (scope.meter.refusal !== null || !admit(scope, "facts", scope.tables.callReads === null ? 3 : 2)) return null;
  const completed: CallRead = { call, read: null, interfaceBinding: null, construction };
  (scope.tables.callReads ??= new Map()).set(node, completed);
  return completed;
}

function constructBindingUse(scope: CaptureScope, selection: SelectedCall, type: Type): ConstructBindingUse | null {
  const { application } = selection;
  const owner = application.class;
  if (application.kind !== "construct" || owner === undefined || selection.diagnostics.length !== 0
    || owner.typeArguments.length === 0 || !admit(scope, "edges")) return null;
  const target = scope.shape.getTypeReferenceTarget(type);
  const symbol = target === undefined ? undefined : scope.checker.getTypeSymbol(target);
  if (symbol === undefined || scope.checker.getSymbolValueDeclaration(symbol) !== owner.declaration
    || scope.checker.getDeclaredTypeOfSymbol(symbol) !== target)
    return throwInvariant(invariant("A construction result must belong to its actual selected class."));
  const { ast } = scope.checked;
  const parameters = ast.typeParameters(owner.declaration);
  const actual = scope.shape.getTypeReferenceArgumentInfos(type);
  const written = ast.typeArguments(application.invocation);
  if (actual === undefined || actual.length !== owner.typeArguments.length || actual.length !== parameters.length)
    return throwInvariant(invariant("A construction result must retain its actual ordered class arguments."));
  let slots: Map<Type, DeclaredArgumentUse> | undefined;
  for (let index = 0; index < actual.length; ++index) {
    if (!admit(scope, "edges")) return null;
    const slot = actual[index];
    const binding = owner.typeArguments[index];
    const parameter = parameters[index];
    if (slot?.scope !== "local" || binding === undefined || parameter === undefined || binding.declaration !== parameter
      || binding.typeParameter !== slot.parameter || binding.checkedArgument !== slot.argument
      || binding.explicitTypeNode !== written[index] || slots?.has(slot.parameter) === true)
      return throwInvariant(invariant("A construction result slot must retain its own selected binder and argument."));
    const source = binding.explicitTypeNode ?? binding.defaultTypeNode;
    if (source === undefined) continue;
    if (binding.defaultTypeNode !== undefined && (binding.explicitTypeNode !== undefined
      || ast.as.AsTypeParameterDeclaration(parameter)?.DefaultType !== source))
      return throwInvariant(invariant("A construction result default must belong to its actual class parameter."));
    const answer = sourceType(scope, { kind: "annotation", node: source });
    if (scope.meter.refusal !== null) return null;
    if (answer?.type !== slot.argument || answer.causes.length !== 0) continue;
    if (!admit(scope, "facts", slots === undefined ? 3 : 2)) return null;
    (slots ??= new Map()).set(slot.parameter, { authored: source, selected: source, argument: slot.argument });
  }
  if (slots === undefined) return null;
  const signature = application.instantiatedSignature;
  const result = sourceType(scope, { kind: "signature-return", signature });
  if (scope.meter.refusal !== null) return null;
  if (result?.type !== type || result.causes.length !== 0
    || signature !== application.signature && signature.target !== application.signature)
    return throwInvariant(invariant("A construction result must retain its actual applied signature return."));
  const formals = constructFormalUses(scope, application.signature, signature, slots);
  if (scope.meter.refusal !== null || !admit(scope, "facts", 2)) return null;
  return { result: { kind: "declared-arguments", slots }, formals };
}

function constructFormalUses(scope: CaptureScope, original: Signature, applied: Signature,
  slots: ReadonlyMap<Type, DeclaredArgumentUse>): ReadonlyMap<number, Node> | null {
  if (original === applied) return null;
  const sources = signatureParameters(scope, original);
  const selected = signatureParameters(scope, applied);
  if (sources === null || selected === null) return null;
  if (sources.length !== selected.length)
    return throwInvariant(invariant("An applied constructor must retain its actual ordered formals."));
  let uses: Map<number, Node> | undefined;
  for (let index = 0; index < sources.length; ++index) {
    if (!admit(scope, "edges")) return null;
    const source = sources[index];
    const formal = selected[index];
    if (source === undefined || formal === undefined || source.declaration === undefined || formal.declaration !== source.declaration
      || original.parameters[index] !== source.sourceSymbol || applied.parameters[index] !== formal.sourceSymbol)
      return throwInvariant(invariant("An applied constructor formal must retain its actual original declaration."));
    const binding = slots.get(source.type);
    if (binding === undefined || formal.type !== binding.argument || source.typeSource === undefined
      || scope.checked.ast.typeNode(source.declaration) !== source.typeSource) continue;
    const name = parameterReferenceName(scope, source.typeSource);
    const binder = scope.checker.getTypeSymbol(source.type);
    if (name === undefined || binder === undefined || scope.checker.getSymbolAtLocation(name) !== binder) continue;
    const roots = scope.checker.getRootSymbols(formal.sourceSymbol);
    if (roots.length !== 1 || roots[0] !== source.sourceSymbol)
      return throwInvariant(invariant("A substituted constructor formal must belong to its actual original parameter."));
    if (!admit(scope, "facts", uses === undefined ? 2 : 1)) return null;
    (uses ??= new Map()).set(index, binding.authored);
  }
  return uses ?? null;
}

function methodCalleeUse(scope: CaptureScope,
  member: Pick<CheckedMember, "expression" | "selectedDeclaration" | "receiver">,
  binding: MemberBindingUse | ResultMemberBindingUse | null = null): MethodCalleeUse | null {
  if (scope.tables.callReads === null || !admit(scope, "edges")) return null;
  const owner = scope.checked.ast.parent(member.expression);
  const read = owner === undefined ? null : scope.tables.callReads.get(owner)?.read ?? null;
  if (read === null || "Kind" in read || read.kind !== "selected-method-result") return null;
  const { access, declarationSignature } = read;
  if (access.expression !== member.expression) return null;
  if (access.receiver.expression !== member.receiver.expression || access.receiver.type !== member.receiver.type ||
    member.selectedDeclaration !== declarationSignature.declaration)
    return throwInvariant(invariant("A selected method callee read must retain its actual checked access."));
  return admit(scope, "facts") ? { kind: "method-callee", result: read, member: binding } : null;
}

function captureNumericToken(scope: CaptureScope, node: Node): RawNumericLiteral {
  return scope.numericLiterals.get(node) ?? throwInvariant(invariant("A numeric literal requires its exact admitted syntax token."));
}

function forwardedNumericToken(scope: CaptureScope, source: Node): RawNumericLiteral | null {
  if (!admit(scope, "edges")) return null;
  const known = scope.numericLiterals.get(source);
  if (known !== undefined) return known;
  const ast = scope.checked.ast;
  const file = ast.getSourceFile(source);
  const module = file === undefined ? undefined : moduleOfFile(scope.program, file, ast);
  const input = module === undefined ? undefined : OpenedProgram.file(scope.program, module);
  if (file === undefined || module === undefined || input?.file !== file)
    return throwInvariant(invariant("A forwarded numeric annotation requires its actual admitted source file."));
  const literal = authoredNumericType({ ast, module, sourceText: input.text, displacement: input.displacement }, source);
  if (literal !== null) scope.numericLiterals.set(source, literal);
  return literal;
}

type TypeCapture = Extract<CaptureTask, { readonly kind: "type" }>;

function indexedTupleArgument(scope: CaptureScope, receiver: Type, object: Node, declaration: Node, result: Type): Node | undefined {
  if (!admit(scope, "edges", 2)) return undefined;
  const ast = scope.checked.ast;
  const owner = ast.parent(declaration);
  const annotation = ast.typeNode(declaration);
  if (ast.kindName(owner) !== "KindInterfaceDeclaration" || annotation === undefined) return undefined;
  const name = parameterReferenceName(scope, annotation);
  const target = scope.shape.getTypeReferenceTarget(receiver);
  const symbol = target === undefined ? undefined : scope.checker.getTypeSymbol(target);
  if (name === undefined || target === undefined || symbol === undefined ||
    scope.checker.getSymbolAtLocation(ast.name(owner)) !== symbol) return undefined;
  const declared = sourceType(scope, { kind: "annotation", node: annotation });
  if (declared === undefined || declared.causes.length !== 0 || !admit(scope, "edges")) return undefined;
  const parameter = scope.checker.getTypeSymbol(declared.type);
  if (parameter === undefined || scope.checker.getSymbolAtLocation(name) !== parameter) return undefined;
  const source = unparenthesizedType(scope, object);
  if (scope.meter.refusal !== null) return undefined;
  const application = writtenApplication(scope, source);
  const bracketed = application === null ? writtenBracketedElement(scope, object) : undefined;
  if (scope.meter.refusal !== null || application === null && bracketed === undefined) return undefined;
  if (application?.name !== undefined && application.name !== null && !bindsWrittenTypeTarget(scope, application.name, symbol))
    return undefined;
  const binding = readInterfaceApplication(scope, receiver, target);
  if (binding == null) return undefined;
  const inputs = binding.arguments;
  let ordinal = 0;
  for (let position = 0; position < inputs.length; ++position) {
    if (!admit(scope, "edges")) return undefined;
    const entry = inputs[position];
    if (entry === undefined) return throwInvariant(invariant("An indexed tuple must retain each actual native slot."));
    if (entry.scope !== "local") continue;
    const index = ordinal++;
    if (entry.parameter !== declared.type) continue;
    if (entry.argument !== result || !admit(scope, "edges")) return undefined;
    const argument = application === null ? index === 0 ? bracketed : undefined : application.arguments[index];
    if (argument === undefined || tupleSyntax(scope, argument) === undefined) return undefined;
    const written = sourceType(scope, { kind: "annotation", node: argument });
    return written?.type === result && written.causes.length === 0 ? argument : undefined;
  }
  return undefined;
}

function declaredIndexResult(scope: CaptureScope, task: TypeCapture, type: Type): RawTypeForm | null | undefined {
  const receipt = task.answer.indexedRead;
  if (receipt?.kind !== "declared-index-read") return undefined;
  if (!admit(scope, "edges")) return null;
  if (!hasDeclaredIndexReadEvidence(receipt))
    return throwInvariant(invariant("An indexed result requires its actual native declared-index receipt."));
  const tuple = scope.shape.isTuple(type);
  const declarations = tuple ? null : mergedArgumentGroup(scope, type);
  if (!tuple && declarations === null) return scope.meter.refusal === null ? undefined : null;
  const written = task.originalUse === null ? undefined : admittedTypeUse(scope, task.originalUse);
  if (scope.meter.refusal !== null) return null;
  const ast = scope.checked.ast;
  const syntax = ast.as.AsIndexedAccessTypeNode(receipt.annotation);
  if (receipt.result !== type || written !== receipt.annotation && task.answer.typeSource !== receipt.annotation
    || syntax?.ObjectType === undefined || syntax.IndexType === undefined
    || ast.kindName(receipt.declaration) !== "KindIndexSignature")
    return throwInvariant(invariant("An indexed result must retain its actual checked index signature and annotation."));
  const receiver = sourceType(scope, { kind: "annotation", node: syntax.ObjectType });
  if (scope.meter.refusal !== null) return null;
  const index = sourceType(scope, { kind: "annotation", node: syntax.IndexType });
  if (scope.meter.refusal !== null) return null;
  if (receiver?.type !== receipt.receiver || receiver.causes.length !== 0 || index?.type !== receipt.index || index.causes.length !== 0)
    return throwInvariant(invariant("An indexed result must retain its actual checked receiver and index operands."));
  if (declarations !== null) return captureMergedParameter(scope, declarations);
  const argument = indexedTupleArgument(scope, receipt.receiver, syntax.ObjectType, receipt.declaration, type);
  if (scope.meter.refusal !== null) return null;
  return argument === undefined ? undefined : captureTuple(scope, type, task.position, argument, null, null, task.contextual);
}

function indexedPropertyOf(answer: ResolvedSourceTypeInfo): Node | undefined {
  const receipt = answer.indexedRead;
  return receipt?.kind === "indexed-read" && receipt.properties.length === 1 ? receipt.properties[0] : undefined;
}

function indexedLiteralSource(scope: CaptureScope, property: Node): Node | undefined {
  const annotation = unparenthesizedType(scope, property);
  if (annotation === undefined || scope.checked.ast.kindName(annotation) === "KindLiteralType") return annotation;
  const selected = sourceType(scope, { kind: "annotation", node: property });
  return selected?.causes.length === 0 ? selected.typeSource : undefined;
}

function exactNumericUnion(scope: CaptureScope, task: TypeCapture): RawTypeForm | undefined | null {
  const ast = scope.checked.ast;
  const position = scope.tables.components[task.position];
  const original = task.originalUse;
  const direct = original !== null && "module" in original && position?.path === null && sameSource(position.root, original)
    ? admittedTypeUse(scope, original) : undefined;
  const selected = task.answer.indexedRead?.kind === "indexed-read" ? task.answer.indexedRead : undefined;
  const source = selected?.annotation ?? task.answer.typeSource ?? direct;
  if (source === undefined || ast.kindName(source) !== (selected === undefined ? "KindUnionType" : "KindIndexedAccessType")) return undefined;
  const operands = selected?.properties ?? ast.as.AsUnionTypeNode(source)?.Types?.Nodes;
  if (selected !== undefined && operands?.length === 1) return undefined;
  if (operands === undefined || operands.length < 2)
    return throwInvariant(invariant("An authored union requires its actual constituent syntax."));
  if (selected !== undefined && !admit(scope, "facts")) return null;
  const indexedOperands: Node[] | null = selected === undefined ? null : [];
  for (const original of operands) {
    if (original === undefined) return throwInvariant(invariant("An authored union cannot omit a constituent."));
    if (!admit(scope, "edges")) return null;
    const operand = indexedOperands === null ? original : indexedLiteralSource(scope, original);
    if (operand === undefined || ast.kindName(operand) !== "KindLiteralType" || forwardedNumericToken(scope, operand) === null)
      return scope.meter.refusal === null ? undefined : null;
    if (indexedOperands !== null) {
      if (!admit(scope, "facts")) return null;
      indexedOperands.push(operand);
    }
  }
  const annotation = referenceTo(scope, scope.program, source);
  if (scope.meter.refusal !== null) return null;
  if (annotation === null) return throwInvariant(invariant("An authored numeric union requires its actual admitted source."));
  const members: RawTypeId[] = [];
  const sources: RawNodeRef[] | null = selected === undefined ? null : [];
  for (const operand of indexedOperands ?? operands) {
    if (operand === undefined) return throwInvariant(invariant("An authored numeric union requires its actual constituent."));
    const reference = referenceTo(scope, scope.program, operand);
    if (scope.meter.refusal !== null) return null;
    if (reference === null) return throwInvariant(invariant("An authored numeric union constituent requires its actual admitted source."));
    const member = rawType(scope, () => sourceType(scope, { kind: "annotation", node: operand }), component(scope, reference, null), reference, null, operand);
    if (member === null) return null;
    members.push(member);
    sources?.push(reference);
  }
  return { kind: "union", members,
    numericOrigin: sources === null ? { kind: "authored", annotation } : { kind: "indexed-read", annotation, sources } };
}

function primitiveAnnotationKind(kind: string): boolean {
  return kind === "KindTypeReference" || kind === "KindImportType" || kind === "KindNumberKeyword"
    || kind === "KindBigIntKeyword" || kind === "KindStringKeyword" || kind === "KindBooleanKeyword";
}

type SelectedPrimitive = Extract<RawCheckedType["primitive"], { readonly kind: "available" }>;

function primitiveMarkerAt(scope: CaptureScope, annotation: Node | undefined) {
  if (annotation === undefined || !primitiveAnnotationKind(scope.checked.ast.kindName(annotation)) || !admit(scope, "edges")) return undefined;
  return scope.checked.sourceFacts.getFact(annotation, sourcePrimitiveFactKey);
}

function indexedMarkerSite(scope: CaptureScope, answer: ResolvedSourceTypeInfo): Node | undefined {
  const property = indexedPropertyOf(answer);
  if (property === undefined || !admit(scope, "edges")) return undefined;
  const annotation = unparenthesizedType(scope, property);
  return primitiveMarkerAt(scope, annotation) === undefined ? undefined : annotation;
}

function retainPrimitive(scope: CaptureScope, primitive: NonNullable<ReturnType<typeof primitiveMarkerAt>>): SelectedPrimitive | undefined {
  return admit(scope, "facts") ? { kind: "available", value: { primitive: primitive.kind, runtimeBase: primitive.runtimeBase } } : undefined;
}

function selectedAliasAnnotation<Value>(scope: CaptureScope, annotation: Node, type: Type, select: (target: Node) => Value | undefined): Value | undefined {
  const { ast } = scope.checked;
  let current = annotation;
  let visited: Set<Node | CheckerSymbol> | null = null;
  const enter = (value: Node | CheckerSymbol): boolean => {
    if (visited?.has(value) === true || !admit(scope, "facts", visited === null ? 2 : 1)) return false;
    (visited ??= new Set()).add(value);
    return true;
  };
  for (;;) {
    if (!admit(scope, "edges")) return undefined;
    const name = ast.as.AsTypeReferenceNode(current)?.TypeName;
    if (name === undefined) return undefined;
    let selected = scope.checker.getSymbolAtLocation(name);
    while (selected !== undefined) {
      if (!admit(scope, "edges")) return undefined;
      const step = scope.checker.getAliasStep(selected);
      if (step === undefined) break;
      if (step.kind !== "symbol" || !enter(selected)) return undefined;
      selected = step.symbol;
    }
    if (selected === undefined || !admit(scope, "edges")) return undefined;
    const declarations = scope.checker.getSymbolDeclarations(selected);
    const [declaration] = declarations;
    if (declarations.length !== 1 || declaration === undefined || ast.kindName(declaration) !== "KindTypeAliasDeclaration"
      || !enter(declaration)) return undefined;
    const use = sourceType(scope, { kind: "annotation", node: current });
    if (use?.type !== type || use.causes.length !== 0 || !admit(scope, "edges")) return undefined;
    const target = unparenthesizedType(scope, ast.typeNode(declaration));
    if (target === undefined) return undefined;
    const value = select(target);
    if (scope.meter.refusal !== null) return undefined;
    if (value !== undefined) {
      const answer = sourceType(scope, { kind: "annotation", node: target });
      return answer?.type === type && answer.causes.length === 0 ? value : undefined;
    }
    if (ast.kindName(target) !== "KindTypeReference") return undefined;
    current = target;
  }
}

function sourcePrimitiveAt(scope: CaptureScope, written: Node | undefined, type: Type, indexed: ResolvedSourceTypeInfo | undefined): SelectedPrimitive | undefined {
  const annotation = unparenthesizedType(scope, written);
  const direct = primitiveMarkerAt(scope, annotation);
  if (scope.meter.refusal !== null) return undefined;
  if (direct !== undefined) {
    const selected = sourceType(scope, { kind: "annotation", node: annotation });
    return selected?.type === type && selected.causes.length === 0 ? retainPrimitive(scope, direct) : undefined;
  }
  if (indexed === undefined && annotation !== undefined && scope.checked.ast.kindName(annotation) === "KindTypeReference" &&
    (scope.shape.isNumberLike(type) || scope.shape.isBigIntLike(type) || scope.shape.isBooleanLike(type) || scope.shape.isStringLike(type))) {
    const marker = selectedAliasAnnotation(scope, annotation, type, target => primitiveMarkerAt(scope, target));
    return marker === undefined ? undefined : retainPrimitive(scope, marker);
  }
  const authored = indexed ?? (scope.checked.ast.kindName(annotation) === "KindIndexedAccessType"
    ? sourceType(scope, { kind: "annotation", node: annotation }) : undefined);
  if (authored?.type !== type || authored.causes.length !== 0) return undefined;
  const property = indexedPropertyOf(authored);
  if (property === undefined || !admit(scope, "edges")) return undefined;
  const primitive = primitiveMarkerAt(scope, unparenthesizedType(scope, property));
  return primitive === undefined ? undefined : retainPrimitive(scope, primitive);
}

function primitiveCallResult(scope: CaptureScope, call: ResolvedSourceCallInfo, answer: ResolvedSourceTypeInfo): SelectedPrimitive | undefined {
  if (call.kind !== "applicable" || call.resultType !== answer.type || !admit(scope, "edges")) return undefined;
  const { application } = call.selection;
  const { signature, instantiatedSignature, signatureShape } = application;
  const declaration = signatureShape.declaration;
  if (application.invocation !== call.call || application.kind !== "call" || signatureShape.composite !== undefined
    || declaration === undefined || signature.declaration !== declaration
    || instantiatedSignature !== signature && (instantiatedSignature.target !== signature || instantiatedSignature.declaration !== declaration))
    return undefined;
  const selected = sourcePrimitiveAt(scope, scope.checked.ast.typeNode(declaration), answer.type, undefined);
  if (selected === undefined) return undefined;
  const original = sourceType(scope, { kind: "signature-return", signature });
  if (original?.type !== answer.type || original.causes.length !== 0) return undefined;
  if (instantiatedSignature === signature) return selected;
  const applied = sourceType(scope, { kind: "signature-return", signature: instantiatedSignature });
  return applied?.type === answer.type && applied.causes.length === 0 ? selected : undefined;
}

function noInferSource(scope: CaptureScope, annotation: Node | undefined, selected: Type): Node | undefined {
  let operand: Node | undefined;
  while (annotation !== undefined && scope.checked.ast.kindName(annotation) === "KindTypeReference"
    && scope.shape.isNoInferApplication(annotation, selected)) {
    if (!admit(scope, "edges")) return undefined;
    const arguments_ = scope.checked.ast.as.AsTypeReferenceNode(annotation)?.TypeArguments?.Nodes;
    const inner: Node | undefined = arguments_?.[0];
    if (arguments_?.length !== 1 || inner === undefined || scope.checked.ast.parent(inner) !== annotation)
      return throwInvariant(invariant("A checked inference barrier requires its original type argument."));
    operand = inner;
    annotation = inner;
    if (scope.checked.ast.kindName(inner) === "KindTypeReference") {
      const answer = sourceType(scope, { kind: "annotation", node: inner });
      if (answer === undefined || answer.causes.length !== 0) break;
      selected = answer.type;
    }
  }
  return operand;
}

function storeRawType(scope: CaptureScope, row: TypeCapture, form: RawFact<RawTypeForm>, literal: RawLiteral | null,
  alias: RawCheckedType["alias"], operand: Node | undefined, type: Type): void {
  const primitive = scope.sourcePrimitiveFacts && form.kind === "available" && literal === null
    ? row.selectedPrimitive ?? sourcePrimitiveAt(scope, operand ?? (row.originalUse === null ? row.answer.typeSource : admittedTypeUse(scope, row.originalUse)),
      type, row.answer.indexedRead === undefined ? undefined : row.answer) : undefined;
  if (scope.meter.refusal !== null) return;
  const authoredTypeNode = row.originalUse === null ? null : "module" in row.originalUse ? row.originalUse
    : form.kind === "available" && form.value.kind === "substitution" ? referenceTo(scope, scope.program, row.originalUse) : null;
  if (scope.meter.refusal !== null) return;
  scope.tables.types[row.id] = {
    id: row.id, component: row.position, authoredTypeNode,
    declaration: null, definitionOwner: null, definitionFacet: null,
    definitionParameters: available([]), alias, instantiatedBases: available([]), literal: available(literal),
    primitive: primitive ?? notProvided(), form,
  };
}

function captureFacts(scope: CaptureScope, selection?: PendingMappedMember): void {
  while (scope.meter.refusal === null) {
    const next = scope.tables.pending.pop();
    if (next === undefined) return;
    if (next.kind === "leave-type") {
      scope.tables.activeMergedArguments.delete(next.id);
      if (next.key === null) scope.tables.activeTypes.delete(next.type);
      else {
        const active = scope.tables.activeQualifiedTypes.get(next.key);
        active?.delete(next.type);
        if (active?.size === 0) scope.tables.activeQualifiedTypes.delete(next.key);
      }
    } else if (next.kind === "indexed-alias-scope") {
      const { declaration, enter } = next;
      if (scope.tables.activeIndexedAliases.has(declaration) === enter)
        return throwInvariant(invariant("A retained indexed alias must scope exactly its actual body capture."));
      if (enter) scope.tables.activeIndexedAliases.add(declaration);
      else scope.tables.activeIndexedAliases.delete(declaration);
    } else if (next.kind === "merged-inventory-scope") {
      const { symbol, type, enter } = next;
      const active = scope.tables.activeMergedInventories.get(symbol);
      if (enter ? active !== undefined : active !== type)
        return throwInvariant(invariant("A merged declaration must scope exactly its actual inventory capture."));
      if (enter) scope.tables.activeMergedInventories.set(symbol, type);
      else scope.tables.activeMergedInventories.delete(symbol);
    } else if (next.kind === "signature") captureSignature(scope, next.id, next.signature, next.owner, next.signatureKind, next.use);
    else if (next.kind === "signature-parameter") captureSignatureParameter(scope, next.draft, next.index);
    else {
      const { causes } = next.answer;
      const operand = causes.length === 0 ? noInferSource(scope, next.originalUse === null ? next.answer.typeSource
        : admittedTypeUse(scope, next.originalUse), next.answer.type) : undefined;
      if (scope.meter.refusal !== null) return;
      let type = next.answer.type;
      let constrained: Extract<TypeSubstitutionComponents, { kind: "constrained" }> | undefined;
      while (causes.length === 0 && (type.flags & TypeFlagsSubstitution) !== 0) {
        if (!admit(scope, "edges")) return;
        const substitution = scope.shape.getSubstitutionComponents(type);
        if (substitution === undefined) return throwInvariant(invariant("A checked substitution requires its compiler-owned operands."));
        if (substitution.kind === "constrained") { constrained = substitution; break; }
        type = substitution.base;
      }
      let form: RawFact<RawTypeForm>;
      let alias: RawCheckedType["alias"] = available(null);
      let literal: RawLiteral | null = null;
      if (causes.length !== 0) {
        const failed = originalTypeFailure(scope, causes);
        if (failed === null) return;
        form = failed;
      } else if (scope.shape.isError(type)) form = { kind: "unavailable", reason: "missing-original-component", causes: [] };
      else if ((type.flags & TypeFlagsEnumLike) !== 0) {
        if (!admit(scope, "edges")) return;
        const owner = scope.shape.getEnumOwnerDeclaration(type);
        if (owner === undefined) return throwInvariant(invariant("A checked enum type requires its native enum declaration owner."));
        const declaration = referenceTo(scope, scope.program, owner);
        if (scope.meter.refusal !== null) return;
        if (declaration === null) return throwInvariant(invariant("A checked enum declaration belongs to the actual source domain."));
        form = available({ kind: "enum", declaration });
      }
      else {
        const numericUnion = exactNumericUnion(scope, next);
        if (numericUnion === null) return;
        if (numericUnion !== undefined) {
          storeRawType(scope, next, available(numericUnion), null, alias, operand, type);
          continue;
        }
        const boolean = scope.shape.getBooleanLiteralTypeValue(type);
        const string = scope.shape.getStringLiteralTypeValue(type);
        if (boolean !== undefined) literal = { kind: "boolean", value: boolean };
        else if (string !== undefined) literal = { kind: "string", value: string };
        else if ((type.flags & TypeFlagsUniqueESSymbol) !== 0) {
          const symbol = scope.checker.getTypeSymbol(type);
          const declarations = symbol === undefined ? [] : scope.checker.getSymbolDeclarations(symbol);
          if (!admit(scope, "edges")) return;
          const declaration = declarations[0];
          if (declarations.length !== 1 || declaration === undefined)
            return throwInvariant(invariant("A unique symbol must retain its one actual checked declaration."));
          const source = referenceTo(scope, scope.program, declaration);
          if (scope.meter.refusal !== null) return;
          if (source === null) return throwInvariant(invariant("A unique symbol's declaration must belong to the admitted source domain."));
          literal = { kind: "symbol", declaration: source };
        } else if ((scope.shape.isNumberLike(type) || scope.shape.isBigIntLike(type)) && scope.checker.getTypeSymbol(type) === undefined) {
          const numeric = scope.shape.getNumericLiteralTypeValue(type);
          if (numeric !== undefined) {
            const property = indexedPropertyOf(next.answer);
            if (property !== undefined && !admit(scope, "edges")) return;
            const source = property === undefined ? next.answer.typeSource : indexedLiteralSource(scope, property);
            const authored = next.literalNode !== null ? captureNumericToken(scope, next.literalNode)
              : source === undefined ? null : forwardedNumericToken(scope, source);
            if (scope.meter.refusal !== null) return;
            literal = typeof numeric === "number"
              ? { kind: "number", value: authored === null ? { kind: "checker-value", value: numeric } : { kind: "authored", literal: authored } }
              : { kind: "bigint", value: authored === null ? { kind: "checker-value", value: numeric }
                : { kind: "authored", literal: authored, checked: numeric } };
          }
        }
        const base = literal === null ? type : scope.shape.getBaseTypeOfLiteralType(type);
        if (base === undefined) return throwInvariant(invariant("A captured literal type requires its actual SDK base type."));
        const bindingUse = next.bindingUse?.kind === "receiver-projection" ? projectedReceiver(scope, next.bindingUse, base)
          : next.bindingUse?.kind === "callback-input" ? callbackBindingUse(scope, next.bindingUse, base)
          : next.bindingUse?.kind === "rest-input" ? next.bindingUse.selected === base
            ? restBindingUse(scope, next.bindingUse.syntax, next.bindingUse.original, base, next.bindingUse.receiver) : null
          : next.bindingUse?.kind === "composed-union" ? next.bindingUse.type === base ? next.bindingUse : null
          : next.bindingUse?.kind === "direct-result" ? directResultUse(scope, next.bindingUse, base)
          : next.bindingUse?.kind === "union-result" ? unionArmUse(scope, base, null, next.bindingUse)
          : next.bindingUse?.kind === "projected-operand" || next.bindingUse?.kind === "merged-slot" ? null : next.bindingUse;
        const projection = next.bindingUse?.kind === "projected-operand" ? next.bindingUse : null;
        if (scope.meter.refusal !== null) return;
        const use = bindingUse ?? (next.originalUse === null ? null : scope.shape.isUnion(base)
          ? authoredFormalAnnotation(scope, next, base) ?? (scope.meter.refusal !== null ? null :
            authoredComposedUnion(scope, base, next.originalUse) ?? (scope.meter.refusal === null ? unionArmUse(scope, base, next.originalUse, null) : null))
          : receiverBindingUse(scope, base, next.originalUse));
        if (scope.meter.refusal !== null) return;
        const ancestor = use === null ? scope.tables.activeTypes.get(type) : scope.tables.activeQualifiedTypes.get(use)?.get(type);
        let captured: RawTypeForm | null;
        if (ancestor === undefined) {
          const exit: Extract<CaptureTask, { readonly kind: "leave-type" }> = { kind: "leave-type", id: next.id, type, key: use };
          scope.tables.pending.push(exit);
          const source = use?.kind === "direct-result" ? use.source ?? operand ?? next.originalUse : operand ?? next.originalUse;
          const indexed = (base.flags & TypeFlagsIndexedAccess) !== 0;
          const written = indexed && source !== null && "module" in source ? admittedTypeUse(scope, source) : undefined;
          const writtenKind = scope.checked.ast.kindName(written);
          const indexedResult = next.bindingUse === null ? declaredIndexResult(scope, next, base) : undefined;
          if (indexedResult !== undefined) captured = indexedResult;
          else if (next.bindingUse?.kind === "merged-slot") {
            if (next.bindingUse.type !== base) return throwInvariant(invariant("A merged slot argument must retain its actual native parameter."));
            captured = captureMergedParameter(scope, next.bindingUse.declarations);
          } else if (use?.kind === "class-slot" && use.type === base) {
            captured = captureParameter(scope, use.parameter);
          } else if (indexed && writtenKind !== "KindIndexedAccessType") {
            const position = scope.tables.components[next.position];
            if (position === undefined) return throwInvariant(invariant("An indexed answer must retain its actual component."));
            captured = position.path === null && writtenKind === "KindTypeReference" && base.alias !== undefined
              ? deferredAliasApplication(scope, base, position, written) : null;
            if (scope.meter.refusal !== null) return;
            if (captured === null) {
              const selected = selectedIndexedType(scope, base, next.position, projection);
              if (selected === null) return;
              alias = available(selected.alias);
              captured = selected.form;
            }
          } else captured = typeForm(scope, base, next, source, use, projection, selection?.receiverType === next.id ? selection : undefined, constrained);
          if (captured === null) return;
          if (exit.key === null) scope.tables.activeTypes.set(type, next.id);
          else {
            const active = scope.tables.activeQualifiedTypes.get(exit.key);
            if (active === undefined) scope.tables.activeQualifiedTypes.set(exit.key, new Map([[type, next.id]]));
            else active.set(type, next.id);
          }
          if (captured.kind === "merged-interface-dependency" || next.bindingUse?.kind === "interface-description")
            scope.tables.activeMergedArguments.add(next.id);
        } else {
          const original = scope.tables.types[ancestor];
          if (original?.form.kind !== "available")
            return throwInvariant(invariant("A native type backedge requires its actual available captured ancestor form."));
          if (original.form.value.kind === "indexed-access" || original.form.value.kind === "indexed-alias-dependency") {
            const retained = selectedIndexedType(scope, base, next.position, projection, true);
            if (retained === null) return;
            alias = available(retained.alias);
            captured = retained.form;
          } else if (original.form.value.kind === "merged-interface-dependency") {
            if (!admit(scope, "edges")) return;
            captured = { kind: "merged-interface-backedge", group: original.form.value.group, application: original.id };
          } else captured = original.form.value;
        }
        if (captured === null) return;
        form = available(captured);
      }
      storeRawType(scope, next, form, literal, alias, operand, type);
    }
  }
}

function captureEnum(scope: CaptureScope, node: Node, declaration: RawNodeRef): RawEnum | null {
  if (!admit(scope, "facts") || !admit(scope, "edges")) return null;
  const name = scope.checked.ast.name(node);
  const symbol = name === undefined ? undefined : scope.checker.getSymbolAtLocation(name);
  if (symbol === undefined) return throwInvariant(invariant("A checked enum declaration has no native declaration symbol."));
  if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
  const owner = scope.checker.getSymbolValueDeclaration(symbol);
  if (owner === undefined || scope.checked.ast.kindName(owner) !== "KindEnumDeclaration")
    return throwInvariant(invariant("An enum symbol needs its actual nominal declaration."));
  const nominal = referenceTo(scope, scope.program, owner);
  if (scope.meter.refusal !== null) return null;
  if (nominal === null) return throwInvariant(invariant("The enum's nominal declaration must belong to the actual source domain."));
  const declared = scope.checker.getSymbolDeclarations(symbol);
  const declarations: RawNodeRef[] = [];
  for (let index = 0; index < declared.length; index += 1) {
    if (!admit(scope, "edges")) return null;
    const part = declared[index];
    if (part === undefined) return throwInvariant(invariant("An enum declaration inventory is dense."));
    if (scope.checked.ast.kindName(part) !== "KindEnumDeclaration") continue;
    const reference = referenceTo(scope, scope.program, part);
    if (scope.meter.refusal !== null) return null;
    if (reference === null) return throwInvariant(invariant("An enum part must belong to the actual checked source domain."));
    if (!admit(scope, "facts")) return null;
    declarations.push(reference);
  }
  const members: RawEnumMember[] = [];
  const authored = scope.checked.ast.members(node);
  for (let index = 0; index < authored.length; index += 1) {
    if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
    const member = authored[index];
    if (member === undefined || scope.checked.ast.kindName(member) !== "KindEnumMember")
      return throwInvariant(invariant("An enum member must be its checked declaration's actual authored occurrence."));
    const reference = referenceTo(scope, scope.program, member);
    if (scope.meter.refusal !== null) return null;
    if (reference === null) return throwInvariant(invariant("A checked enum member belongs to the actual source domain."));
    if (!admit(scope, "edges")) return null;
    const value = scope.shape.getConstantValue(member);
    let constant: RawFact<RawEnumConstant> = notProvided();
    if (typeof value === "number") {
      const initializer = scope.checked.ast.as.AsEnumMember(member)?.Initializer;
      const token = initializer === undefined ? null : forwardedNumericToken(scope, initializer);
      if (scope.meter.refusal !== null) return null;
      constant = available({ kind: "number", checkerValue: value, authored: token });
    } else if (typeof value === "string") constant = available({ kind: "string", value });
    members.push({ declaration: reference, constant });
  }
  return { declaration, nominal, declarations, members };
}

function rawSymbol(scope: CaptureScope, symbol: CheckerSymbol): RawSymbolId | null {
  const known = scope.tables.symbolIds.get(symbol);
  if (known !== undefined) return known;
  if (!admit(scope, "facts")) return null;
  const id = rawSymbolId(scope.tables.symbols.length);
  const target = symbolTarget(scope, symbol, null);
  if (target === null) return null;
  scope.tables.symbols.push({ id, name: scope.checker.getSymbolName(symbol), target });
  // The identity is known only once its row exists (R2 M-1): a refusal inside leaves no entry without a row.
  scope.tables.symbolIds.set(symbol, id);
  return id;
}

function bindingTarget(scope: CaptureScope, symbol: CheckerSymbol | undefined): RawSymbolTarget | null {
  if (symbol === undefined) return { kind: "unavailable", reason: "incomplete-association", causes: [] };
  const step = scope.checker.getAliasStep(symbol);
  if (step === undefined) return { kind: "unavailable", reason: "incomplete-association", causes: [] };
  if (step.kind === "unresolved") return originalFailure(scope, step.cause);
  const targetSymbol = step.kind === "symbol" ? step.symbol : step.exportAssignment;
  return symbolTarget(scope, targetSymbol, step.kind === "exported-value-member" ? step.member : null);
}

function originalDiagnosticReference(scope: CaptureScope, diagnostic: CheckerDiagnostic): CheckerDiagnosticRef | null {
  if (!admit(scope, "facts")) return null;
  let root = scope.diagnosticRoots.get(diagnostic);
  if (root === undefined && diagnostic.file !== undefined && diagnostic.file !== scope.file) {
    const path = scope.checked.ast.getFileName(diagnostic.file);
    const module = OpenedProgram.moduleAt(scope.program, path);
    const input = module === undefined ? undefined : OpenedProgram.file(scope.program, module);
    if (input?.file !== diagnostic.file || module === undefined)
      return throwInvariant(invariant("A checker cause must name its actual opened source file."));
    const syntax = fileNumberingOf(scope.deps, scope.program, path, module);
    if (syntax.kind === "refused") {
      scope.meter.refusal = syntax.diagnostic;
      return null;
    }
    captureFileDiagnostics(scope.program, module, input, syntax.numbering.ids, scope.diagnosticRoots, () => admit(scope, "facts"));
    if (scope.meter.refusal !== null) return null;
    root = scope.diagnosticRoots.get(diagnostic);
  }
  if (root === undefined) return throwInvariant(invariant("An actual checker failure must retain membership in its original published checker diagnostic run."));
  return root;
}

function checkerCause(diagnostic: CheckerDiagnosticRef): Cause {
  return { kind: "diagnostic", diagnostic: { kind: "checker", diagnostic } };
}

function originalFailure(scope: CaptureScope, diagnostic: CheckerDiagnostic): Extract<RawFact<never>, { readonly kind: "unavailable" }> | null {
  const root = originalDiagnosticReference(scope, diagnostic);
  return root === null ? null : { kind: "unavailable", reason: "checker-error", causes: [checkerCause(root)] };
}

function originalTypeFailure(scope: CaptureScope, diagnostics: readonly CheckerDiagnostic[]): Extract<RawFact<never>, { readonly kind: "unavailable" }> | null {
  const first = diagnostics[0];
  if (first === undefined) return throwInvariant(invariant("A failed type answer requires its actual original diagnostics."));
  if (diagnostics.length === 1) return originalFailure(scope, first);
  const roots = new Set<CheckerDiagnosticRef>();
  const causes: Cause[] = [];
  for (let index = 0; index < diagnostics.length; index += 1) {
    const diagnostic = diagnostics[index];
    if (diagnostic === undefined) return throwInvariant(invariant("Original type diagnostics must be dense."));
    const root = originalDiagnosticReference(scope, diagnostic);
    if (root === null) return null;
    if (roots.has(root)) continue;
    roots.add(root);
    causes.push(checkerCause(root));
  }
  return { kind: "unavailable", reason: "checker-error", causes };
}

type DeclarationMeaning = "type" | "value" | "both";

function declarationMeaning(kind: string): DeclarationMeaning {
  switch (kind) {
    case "KindInterfaceDeclaration": case "KindTypeAliasDeclaration": case "KindJSTypeAliasDeclaration": case "KindTypeParameter":
      return "type";
    case "KindClassDeclaration": case "KindClassExpression": case "KindEnumDeclaration": case "KindModuleDeclaration":
      return "both";
    default: return "value";
  }
}

function compareDeclaration(left: RawNodeRef, right: RawNodeRef): number {
  return left.module < right.module ? -1 : left.module > right.module ? 1 : left.node - right.node;
}

function selectedSymbolTarget(scope: CaptureScope, target: RawSymbolTarget, meaning: "type" | "value"): RawFact<RawBindingTarget> | null {
  if (target.kind !== "declaration-meanings") return target;
  if (!admit(scope, "facts", 2)) return null;
  return available({ kind: "declarations", declarations: meaning === "type" ? target.typeDeclarations : target.valueDeclarations });
}

function symbolTarget(scope: CaptureScope, targetSymbol: CheckerSymbol, memberTarget: ResolvedAliasTarget | undefined | null): RawSymbolTarget | null {
  const declarations: RawNodeRef[] = [];
  let firstMeaning: DeclarationMeaning | null = null;
  let meanings: { readonly type: RawNodeRef[]; readonly value: RawNodeRef[] } | null = null;
  let targetBinding = false;
  let targetModule: ModuleId | null = null;
  for (const declaration of scope.checker.getSymbolDeclarations(targetSymbol)) {
    if (!admit(scope, "edges")) return null;
    if (declaration === undefined) return throwInvariant(invariant("An alias target declaration inventory contains an absent row."));
    const reference = referenceTo(scope, scope.program, declaration);
    if (scope.meter.refusal !== null) return null;
    if (reference === null) return { kind: "unavailable", reason: "incomplete-association", causes: [] };
    const kind = scope.checked.ast.kindName(declaration);
    if (memberTarget === null && kind === "KindSourceFile") {
      if (targetModule !== null && targetModule !== reference.module)
        return throwInvariant(invariant("A module alias cannot name two different source-file modules."));
      targetModule = reference.module;
    }
    if (isModuleBindingKind(kind.replace(/^Kind/u, ""), scope.checked.ast.name(declaration) !== undefined)) targetBinding = true;
    if (memberTarget === null && !targetBinding) {
      const meaning = declarationMeaning(kind);
      if (firstMeaning === null) firstMeaning = meaning;
      if (meanings === null && firstMeaning !== meaning) {
        if (!admit(scope, "facts", 3) || !admit(scope, "edges", declarations.length)) return null;
        meanings = { type: firstMeaning === "value" ? [] : declarations.slice(), value: firstMeaning === "type" ? [] : declarations.slice() };
      }
      if (meanings !== null) {
        if (!admit(scope, "edges", meaning === "both" ? 2 : 1)) return null;
        if (meaning !== "value") meanings.type.push(reference);
        if (meaning !== "type") meanings.value.push(reference);
      }
    }
    declarations.push(reference);
  }
  if (targetModule !== null) return available({ kind: "module", module: targetModule });
  declarations.sort(compareDeclaration);
  const first = declarations[0];
  if (first === undefined) return { kind: "unavailable", reason: "incomplete-association", causes: [] };
  if (memberTarget !== null) {
    const failed = memberTarget?.kind === "unresolved" ? originalFailure(scope, memberTarget.cause) : null;
    const member = memberTarget?.kind === "symbol" ? rawSymbol(scope, memberTarget.symbol) : null;
    if (scope.meter.refusal !== null) return null;
    return available({ kind: "member", through: [first, ...declarations.slice(1)],
      member: failed ?? (member === null ? { kind: "unavailable", reason: "incomplete-association", causes: [] } : available(member)),
      key: failed ?? { kind: "unavailable", reason: "incomplete-association", causes: [] },
      origins: failed ?? { kind: "unavailable", reason: "incomplete-association", causes: [] } });
  }
  if (targetBinding) {
    if (declarations.length !== 1) return throwInvariant(invariant("A nearest alias binding must identify its actual single syntax occurrence."));
    return available({ kind: "binding", occurrence: first });
  }
  if (meanings !== null) {
    const type = meanings.type.sort(compareDeclaration);
    const value = meanings.value.sort(compareDeclaration);
    const firstType = type[0];
    const firstValue = value[0];
    if (firstType === undefined || firstValue === undefined)
      return throwInvariant(invariant("Separate declarations must retain their actual type and value meanings."));
    if (!admit(scope, "facts", 4) || !admit(scope, "edges", type.length + value.length)) return null;
    return { kind: "declaration-meanings", declarations: [first, ...declarations.slice(1)],
      typeDeclarations: [firstType, ...type.slice(1)], valueDeclarations: [firstValue, ...value.slice(1)] };
  }
  return available({ kind: "declarations", declarations: [first, ...declarations.slice(1)] });
}

interface AppliedCallableTarget {
  readonly original: Signature;
  readonly selected: Signature;
  readonly declaration: Node;
  selectedOwnDeclaration?: boolean;
}

function appliedCallableTarget(scope: CaptureScope, signature: Signature, callable: CallableUse): AppliedCallableTarget | undefined {
  const original = signature.target;
  if (original === undefined || signature.mapper === undefined || signature.composite !== undefined ||
    original.target !== undefined || original.mapper !== undefined || original.composite !== undefined || !admit(scope, "edges")) return undefined;
  if (callable.kind === "callback") return signature === callable.selected && original === callable.original
    ? { original, selected: signature, declaration: callable.syntax } : undefined;
  const declaration = scope.checker.getSignatureDeclaration(original);
  if (declaration === undefined || !callable.declarations.has(declaration)) return undefined;
  const ast = scope.checked.ast;
  const owner = ast.parent(declaration);
  const receiver = callable.kind === "result-member" ? scope.checker.getTypeSymbol(callable.receiver.array.target) : callable.receiver.target;
  if (owner === undefined || ast.kindName(owner) !== "KindInterfaceDeclaration" ||
    receiver === undefined || scope.checker.getSymbolAtLocation(ast.name(owner)) !== receiver) return undefined;
  return { original, selected: signature, declaration };
}

function selectedCallableDeclarationMatches(scope: CaptureScope, target: AppliedCallableTarget): boolean {
  if (scope.meter.refusal !== null) return false;
  if (target.selectedOwnDeclaration === undefined) {
    if (!admit(scope, "edges")) return false;
    target.selectedOwnDeclaration = scope.checker.getSignatureDeclaration(target.selected) === target.declaration;
  }
  return target.selectedOwnDeclaration;
}

function appliedFormalUses(scope: CaptureScope, target: AppliedCallableTarget, use: CallableUse): ReadonlyMap<number, FormalUse> | null {
  const { original, selected: signature, declaration: owner } = target;
  const sources = signatureParameters(scope, original);
  if (sources === null) return null;
  const applied = signatureParameters(scope, signature);
  if (applied === null) return null;
  if (sources.length !== applied.length) return null;
  let uses: Map<number, FormalUse> | undefined;
  for (let index = 0; index < sources.length; index += 1) {
    if (!admit(scope, "edges")) return null;
    const source = sources[index];
    const selected = applied[index];
    if (source === undefined || selected === undefined || source.declaration === undefined || source.declaration !== selected.declaration ||
      original.parameters[index] !== source.sourceSymbol || signature.parameters[index] !== selected.sourceSymbol) continue;
    if (use.kind === "result-member") {
      const { slot, tuple } = use.receiver;
      if (source.type !== slot.parameter || selected.type !== slot.argument || source.parameterKind !== "required" ||
        selected.parameterKind !== "required" || source.acceptsOmission || selected.acceptsOmission) continue;
      const ast = scope.checked.ast;
      if (ast.parent(source.declaration) !== owner || source.typeSource === undefined || ast.typeNode(source.declaration) !== source.typeSource) continue;
      const name = parameterReferenceName(scope, source.typeSource);
      if (name === undefined || !admit(scope, "edges")) continue;
      const binder = scope.checker.getTypeSymbol(slot.parameter);
      if (binder === undefined || scope.checker.getSymbolAtLocation(name) !== binder) continue;
      const roots = scope.checker.getRootSymbols(selected.sourceSymbol);
      if (roots.length !== 1 || roots[0] !== source.sourceSymbol) continue;
      if (!admit(scope, "facts", uses === undefined ? 2 : 1)) return null;
      (uses ??= new Map()).set(index, tuple);
      continue;
    }
    const receiver = use.receiver;
    const bound = receiver.slots.get(source.type);
    const tupleArgument = bound?.declaration === null;
    const originalAnnotation = scope.checked.ast.typeNode(source.declaration);
    const originalName = tupleArgument && originalAnnotation !== undefined ? parameterReferenceName(scope, originalAnnotation) : undefined;
    const binder = originalName === undefined ? undefined : scope.checker.getTypeSymbol(source.type);
    const direct = bound !== undefined && selected.type === bound.argument && (tupleArgument
      ? scope.checked.ast.parent(source.declaration) === owner &&
        source.parameterKind === "required" && selected.parameterKind === "required" && !source.acceptsOmission && !selected.acceptsOmission &&
        source.typeSource === originalAnnotation && binder !== undefined && scope.checker.getSymbolAtLocation(originalName) === binder
      : source.type !== selected.type ||
      source.parameterKind === "required" && selected.parameterKind === "required" && source.typeSource !== undefined
      && source.typeSource === originalAnnotation
      && isMergedBinderUse(scope, source.typeSource, source.type));
    const optional = source.parameterKind === "optional";
    const declaration = !direct && use.kind === "member" && (optional || source.parameterKind === "required") &&
      source.parameterKind === selected.parameterKind && source.acceptsOmission === optional && selected.acceptsOmission === optional &&
      scope.checked.ast.kindName(source.declaration) === "KindParameter" ? scope.checked.ast.as.AsParameterDeclaration(source.declaration) : undefined;
    const syntax = declaration !== undefined && (declaration.QuestionToken !== undefined) === optional &&
      declaration.DotDotDotToken === undefined && declaration.Initializer === undefined ? declaration.Type : undefined;
    const callback = syntax !== undefined && scope.checked.ast.kindName(syntax) === "KindFunctionType" ? syntax : undefined;
    const ast = scope.checked.ast;
    const wholeRest = use.kind === "member" && source.parameterKind === "rest";
    const receiverArray = use.kind === "callback" && source.parameterKind === "required" || wholeRest;
    let arraySyntax: Node | undefined;
    if (!direct && receiverArray && source.parameterKind === selected.parameterKind && source.acceptsOmission === selected.acceptsOmission &&
      (wholeRest || selected.type === receiver.type) && ast.parent(source.declaration) === owner) {
      if (!wholeRest) arraySyntax = ast.typeNode(source.declaration);
      else if (ast.kindName(source.declaration) === "KindParameter") {
        const parameter = ast.as.AsParameterDeclaration(source.declaration);
        if (parameter?.DotDotDotToken !== undefined && parameter.QuestionToken === undefined && parameter.Initializer === undefined)
          arraySyntax = parameter.Type;
      }
    }
    const named = use.kind === "callback" && arraySyntax !== undefined && ast.kindName(arraySyntax) === "KindTypeReference"
      ? ast.as.AsTypeReferenceNode(arraySyntax) : undefined;
    const projected = arraySyntax !== undefined && selected.type === receiver.type &&
      (ast.kindName(arraySyntax) === "KindArrayType" || named?.TypeName !== undefined &&
        scope.checker.getSymbolAtLocation(named.TypeName) === receiver.target) ? arraySyntax : undefined;
    const sole = onlyReceiverSlot(receiver);
    const rest = wholeRest && arraySyntax !== undefined && projected === undefined && sole !== undefined && sole.composition === undefined
      ? restArraySyntax(scope, arraySyntax) : undefined;
    if (!direct && callback === undefined && projected === undefined && rest === undefined) continue;
    if (rest?.kind === "declared") {
      if (sole?.declaration !== null) continue;
      const matches = selectedCallableDeclarationMatches(scope, target);
      if (scope.meter.refusal !== null) return null;
      if (!matches) continue;
    }
    const roots = scope.checker.getRootSymbols(selected.sourceSymbol);
    if (roots.length !== 1 || roots[0] !== source.sourceSymbol) continue;
    if (callback !== undefined) (uses ??= new Map()).set(index,
      { kind: "callback-input", receiver, syntax: callback, optional, original: source.type, selected: selected.type });
    else if (projected !== undefined) (uses ??= new Map()).set(index,
      { kind: "receiver-projection", receiver, syntax: projected, source: { kind: "formal", type: source.type } });
    else if (rest !== undefined) (uses ??= new Map()).set(index,
      { kind: "rest-input", receiver, syntax: rest, original: source.type, selected: selected.type });
    else if (bound !== undefined) (uses ??= new Map()).set(index, bound.composition ?? bound.source);
  }
  return uses ?? null;
}

function rawSignature(scope: CaptureScope, signature: Signature, owner: RawNodeRef, kind: "call" | "construct",
  callable: CallableUse | null = null, appliedTuple: AppliedTupleResult | SelectedMethodResult | null = null,
  construction: ConstructBindingUse | null = null): RawSignatureId | null {
  if (construction !== null) {
    if (kind !== "construct" || callable !== null || appliedTuple !== null)
      return throwInvariant(invariant("A constructor projection belongs to its actual applied construct signature."));
    if (!admit(scope, "facts")) return null;
    const id = rawSignatureId(scope.tables.nextSignature++);
    scope.tables.pending.push({ kind: "signature", id, signature, owner, signatureKind: kind, use: construction });
    return id;
  }
  const target = callable === null ? undefined : appliedCallableTarget(scope, signature, callable);
  if (scope.meter.refusal !== null) return null;
  const resultMember = callable?.kind === "result-member";
  const receiver = target === undefined || resultMember ? undefined : callable?.receiver;
  const formalUses = target === undefined || callable === null ? null : appliedFormalUses(scope, target, callable);
  if (scope.meter.refusal !== null) return null;
  const method = appliedTuple?.kind === "selected-method-result" ? appliedTuple : null;
  if (method !== null || resultMember && formalUses !== null) {
    const retainMember = method !== null && signature === method.selection.application.signature &&
      owner.module === scope.module && scope.ownNodes.get(method.selection.application.invocation) === owner.node;
    if (retainMember && method.memberAtCall !== null) return method.memberAtCall;
    if (!admit(scope, "facts")) return null;
    const id = rawSignatureId(scope.tables.nextSignature++);
    if (retainMember) method.memberAtCall = id;
    scope.tables.pending.push({ kind: "signature", id, signature, owner, signatureKind: kind,
      use: { formals: formalUses, result: appliedTuple } });
    return id;
  }
  const syntax = target === undefined ? undefined : scope.checked.ast.typeNode(target.declaration);
  let result: ResultBindingUse | null = null;
  if (callable?.kind === "member" && target !== undefined && receiver !== undefined && syntax !== undefined) {
    const union = undefinedUnionSyntax(scope, syntax);
    const reference = receiverSyntax(scope, syntax);
    const sole = onlyReceiverSlot(receiver);
    const element = sole?.declaration === null ? writtenBracketedElement(scope, syntax) : undefined;
    const name = sole?.declaration === null ? parameterReferenceName(scope, syntax) : undefined;
    const projectsReceiver = sole?.declaration === null ? tupleReference(scope, syntax) !== undefined
      : sole !== undefined ? reference !== undefined || tupleReference(scope, syntax) !== undefined
      : reference?.name !== undefined && scope.checker.getSymbolAtLocation(reference.name) === receiver.target;
    if (scope.meter.refusal !== null) return null;
    if (union !== undefined) result = { kind: "union-result", syntax: union, original: target.original, receiver };
    else if (name !== undefined || element !== undefined || projectsReceiver || scope.checked.ast.kindName(syntax) === "KindThisType") {
      const carriesTuple = sole?.declaration === null && (name !== undefined || element !== undefined || projectsReceiver);
      const matches = !carriesTuple || selectedCallableDeclarationMatches(scope, target);
      if (scope.meter.refusal !== null) return null;
      if (matches)
        result = name !== undefined ? { kind: "direct-result", receiver, original: target.original, syntax, name }
          : { kind: "receiver-projection", receiver, syntax, source: element === undefined
          ? { kind: "result", signature: target.original } : { kind: "tuple-array-result", signature: target.original, element } };
    }
  } else if (callable?.kind === "callback" && syntax !== undefined && target !== undefined) {
    const name = parameterReferenceName(scope, syntax);
    if (name !== undefined) result = { kind: "direct-result", receiver: callable.receiver, original: target.original, syntax, name };
  }
  const qualifiedUse = formalUses === null && result === null ? undefined : receiver;
  let qualified = qualifiedUse === undefined ? undefined : scope.tables.qualifiedSignatures.get(signature);
  const selector = qualifiedUse === undefined ? undefined : receiverSignatureSelector(qualifiedUse, onlyReceiverSlot(qualifiedUse));
  const binder = selector?.binder;
  let receivers = binder === undefined ? undefined : qualified?.get(binder);
  let occurrences = qualifiedUse === undefined ? undefined : receivers?.get(qualifiedUse.type);
  const source = selector?.source;
  let projections = source === undefined ? undefined : occurrences?.get(source);
  const fields = (result === null ? "" : result.kind === "union-result" ? "u;" : result.kind === "direct-result" ? "d;" : "r;") + (formalUses === null ? "" :
    Array.from(formalUses, ([index, use]) => ("Kind" in use ? "p" : use.kind === "callback-input" ? "f"
      : use.kind === "rest-input" ? use.syntax.kind === "declared" ? "w" : "g" : use.kind === "composed-union" ? "v" : "a") + index).join(","));
  const known = qualifiedUse === undefined ? scope.tables.signatureIds.get(signature) : projections?.get(fields);
  if (known !== undefined) return known;
  if (!admit(scope, "facts")) return null;
  const id = rawSignatureId(scope.tables.nextSignature++);
  if (qualifiedUse === undefined || binder === undefined || source === undefined) scope.tables.signatureIds.set(signature, id);
  else {
    if (qualified === undefined) scope.tables.qualifiedSignatures.set(signature, qualified = new Map());
    if (receivers === undefined) qualified.set(binder, receivers = new Map());
    if (occurrences === undefined) receivers.set(qualifiedUse.type, occurrences = new Map());
    if (projections === undefined) occurrences.set(source, projections = new Map());
    projections.set(fields, id);
  }
  scope.tables.pending.push({ kind: "signature", id, signature, owner, signatureKind: kind,
    use: qualifiedUse === undefined && appliedTuple === null ? null : { formals: formalUses, result: appliedTuple ?? result } });
  return id;
}

function captureSignature(scope: CaptureScope, id: RawSignatureId, signature: Signature, occurrence: RawNodeRef, kind: "call" | "construct",
  use: SignatureBindingUse | null): void {
  const program = scope.program;
  const declarationNode = scope.checker.getSignatureDeclaration(signature);
  const declaration = declarationNode === undefined ? null : referenceTo(scope, program, declarationNode);
  if (scope.meter.refusal !== null) return;
  let retainedOwner = declaration === null ? null : occurrence;
  if (declarationNode === undefined && kind === "construct") {
    if (!admit(scope, "edges")) return;
    const constructorClass = signature.constructorClass;
    if (constructorClass !== undefined) {
      const syntax = scope.checked.ast.kindName(constructorClass);
      if (syntax !== "KindClassDeclaration" && syntax !== "KindClassExpression")
        return throwInvariant(invariant("An implicit constructor must retain its actual native class."));
      retainedOwner = requiredCallReference(scope, constructorClass);
      if (retainedOwner === null) return;
    }
  }
  const owner = retainedOwner ?? occurrence;
  const original = signature.target;
  if (original === signature) return throwInvariant(invariant("A signature cannot be its own original target."));
  const method = use?.result?.kind === "selected-method-result" && original === use.result.selection.application.signature ? use.result : null;
  const target = original === undefined ? null : rawSignature(scope, original, owner, kind, null, method);
  if (original !== undefined && target === null) return;
  const parameterInfos = signatureParameters(scope, signature);
  if (parameterInfos === null) return;
  scope.tables.pending.push({ kind: "signature-parameter", index: 0, draft: { id, signature, target, owner, retainedOwner, kind, declaration,
    parameterInfos, parameters: [], use } });
}

function signatureAnnotationOperator(scope: CaptureScope, annotation: Node | null | undefined, checkedSource: Node | undefined): RawNodeRef | null {
  if (annotation === null || annotation === undefined || checkedSource !== annotation) return null;
  const kind = scope.checked.ast.kindName(annotation);
  if (kind !== "KindConditionalType" && kind !== "KindIndexedAccessType" && kind !== "KindMappedType"
    && (kind !== "KindTypeOperator" || scope.checked.ast.operatorKindName(annotation) !== "KindKeyOfKeyword")) return null;
  if (!admit(scope, "edges")) return null;
  const source = referenceTo(scope, scope.program, annotation);
  if (source === null && scope.meter.refusal === null)
    return throwInvariant(invariant("An exact signature annotation must belong to the admitted source domain."));
  return source;
}

function captureSignatureParameter(scope: CaptureScope, draft: SignatureDraft, index: number): void {
  const { id, owner, parameters } = draft;
  const program = scope.program;
  if (index < draft.parameterInfos.length) {
    const parameter = draft.parameterInfos[index];
    if (parameter === undefined) return throwInvariant(invariant("A signature parameter vector contains a missing entry."));
    const symbol = parameter.sourceSymbol;
    const parameterNode = parameter.declaration;
    const parameterReference = parameterNode === undefined ? null : referenceTo(scope, program, parameterNode);
    if (scope.meter.refusal !== null) return;
    const position = component(scope, owner, { kind: "parameter", signature: id, index });
    if (position === null) return;
    const parameterSymbol = rawSymbol(scope, symbol);
    if (parameterSymbol === null) return;
    scope.tables.pending.push({ kind: "signature-parameter", draft, index: index + 1 });
    const parameterSyntax = parameterNode === undefined || scope.checked.ast.kindName(parameterNode) !== "KindParameter"
      ? undefined : scope.checked.ast.as.AsParameterDeclaration(parameterNode);
    if (parameterNode !== undefined && scope.checked.ast.kindName(parameterNode) === "KindParameter" && parameterSyntax === undefined)
      return throwInvariant(invariant("The checker gave no parameter syntax for its parameter declaration."));
    const originalUse = parameterReference !== null && draft.target === null
      && draft.signature.mapper === undefined && draft.signature.composite === undefined ? parameterSyntax?.Type ?? null : null;
    const operator = signatureAnnotationOperator(scope, originalUse, parameter.typeSource);
    if (scope.meter.refusal !== null) return;
    const role = parameterSyntax?.QuestionToken !== undefined && parameterSyntax.DotDotDotToken === undefined
      && parameter.parameterKind === "optional" && parameter.acceptsOmission ? "optional"
      : parameterSyntax?.QuestionToken === undefined && parameterSyntax?.DotDotDotToken !== undefined && parameter.parameterKind === "rest" ? "rest" : null;
    let providerAnnotation: ResolvedSourceTypeInfo | undefined;
    if (role === "optional" && originalUse !== null && parameterNode !== undefined && parameterSyntax?.Initializer === undefined
      && draft.declaration !== null && parameterReference?.module === draft.declaration.module
      && scope.checker.getSignatureDeclaration(draft.signature) === scope.checked.ast.parent(parameterNode) && draft.signature.parameters[index] === symbol
      && OpenedProgram.file(program, draft.declaration.module)?.providerModel != null) {
      if (!admit(scope, "edges")) return;
      providerAnnotation = sourceType(scope, { kind: "annotation", node: originalUse });
      if (scope.meter.refusal !== null) return;
      if (providerAnnotation === undefined || providerAnnotation.causes.length !== 0)
        return throwInvariant(invariant("A declared native optional formal must retain its actual checked annotation."));
    }
    const formalType = providerAnnotation?.type ?? parameter.type;
    const authoredArms = originalUse !== null && parameterNode !== undefined && parameterSyntax?.Initializer === undefined
      && role !== null && scope.checker.getSignatureDeclaration(draft.signature) === scope.checked.ast.parent(parameterNode) &&
      draft.signature.parameters[index] === symbol ? authoredCompoundArms(scope, formalType, originalUse, providerAnnotation === undefined ? role : "direct",
        () => scope.shape.getUnionOrIntersectionTypes(formalType)) : null;
    if (scope.meter.refusal !== null) return;
    let use: FormalUse | UnionArmUse | AuthoredFormalArms | AppliedRestTupleUnion | undefined = draft.use?.formals?.get(index) ?? authoredArms ?? undefined;
    const optionalAnnotation = scope.sourcePrimitiveFacts && use === undefined && role === "optional" && providerAnnotation === undefined && parameterReference !== null &&
      parameterSyntax?.Initializer === undefined ? parameterSyntax?.Type : undefined;
    const annotationKind = scope.checked.ast.kindName(optionalAnnotation);
    if (optionalAnnotation !== undefined && parameterSyntax !== undefined && (primitiveAnnotationKind(annotationKind)
      || annotationKind === "KindParenthesizedType" || annotationKind === "KindIndexedAccessType") && scope.shape.isUnion(formalType)) {
      if (!admit(scope, "edges")) return;
      const atSlot = sourceType(scope, { kind: "expression", node: parameterSyntax });
      if (scope.meter.refusal !== null) return;
      if (atSlot?.type === formalType && atSlot.causes.length === 0) {
        const written = sourceType(scope, { kind: "annotation", node: optionalAnnotation });
        if (written !== undefined && written.causes.length === 0)
          use = optionalAnnotationArm(scope, formalType, optionalAnnotation, written.type) ?? undefined;
        if (scope.meter.refusal !== null) return;
      }
    }
    if (use === undefined && role === "rest" && draft.target !== null && scope.shape.isUnion(parameter.type)) {
      const acquired = scope.shape.acquireCompletedRestTupleUnion(draft.signature, index, parameter.type, nativeCaptureAdmission(scope));
      if (acquired.kind === "refused") {
        if (acquired.stop !== scope.meter.refusal)
          return throwInvariant(invariant("A projected rest formal must retain its original capture refusal."));
        return;
      }
      if (acquired.kind === "complete") {
        const proof = acquired.value;
        if (!admit(scope, "edges")) return;
        if (proof.original !== draft.signature.target || proof.declaration !== parameterNode || proof.selected !== parameter.type)
          return throwInvariant(invariant("A projected rest union must retain its actual original and applied formals."));
        if (!admit(scope, "facts")) return;
        use = { kind: "applied-rest-tuple-union", position, proof };
      }
    }
    let origin = operator ?? originalUse;
    if (use === undefined && originalUse !== null && operator === null && parameter.parameterKind === "rest"
      && parameterSyntax?.DotDotDotToken !== undefined && scope.shape.isTuple(parameter.type)) {
      if (!admit(scope, "edges")) return;
      const source = referenceTo(scope, program, originalUse);
      if (scope.meter.refusal !== null) return;
      if (source === null) return throwInvariant(invariant("A rest tuple must retain its actual authored annotation."));
      origin = source;
    }
    const type = rawType(scope, () => withoutTypeCause(formalType, providerAnnotation === undefined ? parameter.typeSource : originalUse ?? undefined), position,
      use !== undefined && "Kind" in use ? use : origin, use !== undefined && !("Kind" in use) ? use : null);
    if (type === null) return;
    const initializerNode = parameterSyntax?.Initializer;
    const initializer = initializerNode === undefined ? null : referenceTo(scope, program, initializerNode);
    if (scope.meter.refusal !== null) return;
    if (!admit(scope, "facts")) return;
    const passingFact = declarationPassing(scope, parameterNode);
    const passing: RawParameter["passing"] = passingFact === undefined
      ? parameterSyntax !== undefined && parameterReference !== null && scope.closedCheckerExtensions &&
        snapshotDeclaration(program, parameterReference) ? available("by-value") : notProvided()
      : available(passingFact.mode);
    parameters.push({ declaration: parameterReference, symbol: parameterSymbol, kind: parameter.parameterKind, component: position, type, acceptsOmission: parameter.acceptsOmission,
      initializer, passing });
    return;
  }
  captureSignatureTail(scope, draft);
}

function isMergedBinderUse(scope: CaptureScope, node: Node, type: Type): boolean {
  const name = parameterReferenceName(scope, node);
  const symbol = name === undefined ? undefined : scope.checker.getTypeSymbol(type);
  return symbol !== undefined && scope.checker.getSymbolAtLocation(name) === symbol
    && scope.checker.getSymbolDeclarations(symbol).length > 1;
}

function isMergedBinderArgument(scope: CaptureScope, node: Node, type: Type): boolean {
  if (isMergedBinderUse(scope, node, type)) return true;
  if (!scope.shape.isTuple(type)) return false;
  const syntax = tupleSyntax(scope, node);
  if (syntax === undefined || syntax.elements.length === 0 || !admit(scope, "edges")) return false;
  const actual = scope.shape.getTupleInfo(type);
  if (actual === undefined || actual.readonly !== syntax.readonly || actual.elements.length !== syntax.elements.length) return false;
  for (let index = 0; index < actual.elements.length; index += 1) {
    if (!admit(scope, "edges")) return false;
    const slot = actual.elements[index];
    const source = syntax.elements[index];
    if (slot?.elementKind !== "required" || slot.declaration !== undefined || source === undefined
      || !isMergedBinderUse(scope, source, slot.type)) return false;
  }
  return true;
}

function authoredArgumentSources(scope: CaptureScope, annotation: Node, target: CheckerSymbol,
  inputs: readonly TypeReferenceArgumentInfo[], authorizes: () => boolean, direct: boolean): DeclaredArgumentsUse | null {
  const ast = scope.checked.ast;
  const owner = direct ? unparenthesizedType(scope, annotation) : annotation;
  if (ast.kindName(owner) !== "KindTypeReference" && (!direct || !authoredHeritage(ast, owner))) return null;
  const syntax = writtenApplication(scope, owner);
  if (syntax?.name == null || syntax.arguments.length === 0 || !admit(scope, "edges")
    || !bindsWrittenTypeTarget(scope, syntax.name, target)) return null;
  const arguments_ = syntax.arguments;
  let local = 0;
  let admitted = false;
  let slots: Map<Type, DeclaredArgumentUse> | undefined;
  for (let index = 0; index < inputs.length; index += 1) {
    if (local === arguments_.length) break;
    if (!admit(scope, "edges")) return null;
    const input = inputs[index];
    if (input === undefined) return throwInvariant(invariant("A reference requires every actual native argument slot."));
    if (input.scope !== "local") continue;
    const authored = arguments_[local++];
    if (authored === undefined) return null;
    const operand = direct ? unparenthesizedType(scope, authored) : authored;
    if (operand === undefined) return null;
    const kind = ast.kindName(operand);
    const dependent = direct && ((input.argument.flags & TypeFlagsConditional) !== 0 && kind === "KindConditionalType" ||
      (input.argument.flags & TypeFlagsIndexedAccess) !== 0 && kind === "KindIndexedAccessType" ||
      kind === "KindTypeReference" && scope.shape.getSubstitutionComponents(input.argument) !== undefined);
    const marker = direct && scope.sourcePrimitiveFacts ? primitiveMarkerAt(scope, operand) : undefined;
    if (scope.meter.refusal !== null) return null;
    const nested = direct && (kind === "KindArrayType" || kind === "KindTypeReference"
      && ast.as.AsTypeReferenceNode(operand)?.TypeArguments !== undefined);
    if (marker === undefined && !dependent && !nested && !isMergedBinderArgument(scope, authored, input.argument)) {
      if (scope.meter.refusal !== null) return null;
      continue;
    }
    if (!admitted) {
      if (!authorizes()) return null;
      admitted = true;
    }
    if (!admit(scope, "edges")) return null;
    const answer = sourceType(scope, { kind: "annotation", node: authored });
    if (scope.meter.refusal !== null) return null;
    if (answer?.type !== input.argument || answer.causes.length !== 0) continue;
    if (!admit(scope, "facts")) return null;
    const primitive = marker === undefined ? undefined : retainPrimitive(scope, marker);
    if (scope.meter.refusal !== null) return null;
    (slots ??= new Map()).set(input.parameter, { authored, selected: authored, argument: input.argument, primitive });
  }
  return local === arguments_.length && slots !== undefined ? { kind: "declared-arguments", slots } : null;
}

function unchangedResultArguments(scope: CaptureScope, signature: Signature, type: Type): DeclaredArgumentsUse | null {
  const original = signature.target;
  const declaration = original?.declaration;
  const ast = scope.checked.ast;
  if (original === undefined || declaration === undefined || signature.declaration !== declaration || signature.composite !== undefined
    || ast.kindName(declaration) !== "KindMethodSignature" || !scope.shape.isTypeReference(type)) return null;
  const annotation = ast.typeNode(declaration);
  if (annotation === undefined || ast.kindName(annotation) !== "KindTypeReference" || !admit(scope, "edges")) return null;
  const owner = scope.shape.getTypeReferenceTarget(type);
  const target = scope.checker.getTypeSymbol(owner);
  if (target === undefined || !admit(scope, "edges")) return null;
  const inputs = scope.shape.getTypeReferenceArgumentInfos(type);
  return inputs === undefined ? null : authoredArgumentSources(scope, annotation, target, inputs, () => {
    if (!admit(scope, "edges")) return false;
    const answer = sourceType(scope, { kind: "signature-return", signature: original });
    return answer?.type === type && answer.typeSource === annotation && answer.causes.length === 0;
  }, false);
}

function captureSignatureTail(scope: CaptureScope, draft: SignatureDraft): void {
  const { id, signature, target, owner, kind, declaration, parameters } = draft;
  const program = scope.program;
  // The explicit this receiver (K-3361), which the checker keeps apart from the ordinary parameters: the SDK's own
  // query answers it, so its absence is the checker's, not assumed.
  const thisSymbol = scope.checker.getSignatureThisParameter(signature);
  let receiver: RawParameter | null = null;
  if (thisSymbol !== undefined) {
    const receiverNode = scope.checker.getSymbolDeclarations(thisSymbol)[0];
    const receiverReference = receiverNode === undefined ? null : referenceTo(scope, program, receiverNode);
    if (scope.meter.refusal !== null) return;
    const position = component(scope, owner, { kind: "receiver", signature: id });
    if (position === null) return;
    const receiverSymbol = rawSymbol(scope, thisSymbol);
    if (receiverSymbol === null) return;
    const type = rawType(scope, () => withoutTypeCause(scope.checker.getTypeOfSymbol(thisSymbol)), position, null);
    if (type === null) return;
    receiver = { declaration: receiverReference, symbol: receiverSymbol, kind: "required", component: position, type, acceptsOmission: false, initializer: null,
      passing: notProvided() };
  }
  const typeParameters: RawTypeId[] = [];
  for (let index = 0; index < signature.typeParameters.length; index += 1) {
    if (!admit(scope, "edges")) return;
    const parameter = signature.typeParameters[index];
    const symbol = parameter === undefined ? undefined : scope.checker.getTypeSymbol(parameter);
    const declarations = symbol === undefined ? [] : scope.checker.getSymbolDeclarations(symbol);
    const ownerNode = declarations.length > 1 && declaration !== null ? admittedTypeUse(scope, declaration) : undefined;
    const selected = declarations.length === 1 ? declarations[0] : symbol !== undefined && ownerNode !== undefined
      ? classifyMergedParameter(scope, symbol, declarations)?.get(ownerNode) : undefined;
    if (scope.meter.refusal !== null) return;
    if (parameter === undefined || selected === undefined || scope.checked.ast.kindName(selected) !== "KindTypeParameter")
      throw new TypeError("front: a signature type parameter requires its actual source declaration");
    const reference = requiredCallReference(scope, selected);
    if (reference === null) return;
    const captured = rawType(scope, () => withoutTypeCause(parameter), component(scope, reference, null), null);
    if (captured === null) return;
    typeParameters.push(captured);
  }
  const declared = declaration !== null && target === null && signature.mapper === undefined && signature.composite === undefined
    ? admittedTypeUse(scope, declaration) : undefined;
  const resultSyntax = declared === undefined ? undefined : scope.checked.ast.typeNode(declared);
  const resultKind = scope.checked.ast.kindName(resultSyntax);
  const originalUse = resultSyntax !== undefined && (resultKind === "KindUnionType" || resultKind === "KindThisType" ||
    scope.sourcePrimitiveFacts && (primitiveAnnotationKind(resultKind) || resultKind === "KindParenthesizedType" || resultKind === "KindArrayType") ||
    declared !== undefined && scope.checked.ast.kindName(declared) === "KindFunctionType" && parameterReferenceName(scope, resultSyntax) !== undefined ||
    receiverInput(scope, resultSyntax) !== undefined || tupleReference(scope, resultSyntax) !== undefined) ? resultSyntax : null;
  const resultPosition = component(scope, owner, { kind: "result", signature: id });
  if (resultPosition === null || !admit(scope, "facts")) return;
  const method = draft.use?.result?.kind === "selected-method-result" ? draft.use.result : null;
  const answer = method !== null && method.selection.application.instantiatedSignature === signature
    ? withoutTypeCause(method.type) : sourceType(scope, { kind: "signature-return", signature });
  if (scope.meter.refusal !== null) return;
  if (method !== null && (answer?.type !== method.type || answer.causes.length !== 0))
    return throwInvariant(invariant("A selected method signature must retain its actual prepared result."));
  const operator = signatureAnnotationOperator(scope, resultSyntax, answer?.typeSource);
  if (scope.meter.refusal !== null) return;
  const direct = resultSyntax !== undefined && answer?.typeSource === resultSyntax
    && scope.checked.ast.kindName(resultSyntax) === "KindTypeReference" ? resultSyntax : null;
  let use: TypeBindingUse | null = draft.use?.result ?? (answer === undefined || answer.causes.length !== 0
    ? null : unchangedResultArguments(scope, signature, answer.type));
  if (scope.meter.refusal !== null) return;
  const projected = answer?.projectedReturn;
  if (use === null && declaration !== null && projected !== undefined) {
    const authored = referenceTo(scope, program, projected.declaration);
    if (scope.meter.refusal !== null) return;
    if (authored !== declaration || projected.selected !== answer?.type)
      return throwInvariant(invariant("A selected signature result must retain its actual declaration and native parameter."));
    if (projected.kind === "receiver") {
      const ast = scope.checked.ast;
      if (target === null || ast.typeNode(projected.declaration) !== projected.annotation
        || ast.kindName(projected.annotation) !== "KindThisType" || !scope.shape.isTuple(projected.selected))
        return throwInvariant(invariant("A selected receiver result must retain its actual written this and mapped tuple."));
      use = { kind: "projected-operand", role: "receiver-tuple-result", type: projected.selected };
    } else {
      const declarations = mergedArgumentGroup(scope, projected.selected);
      if (scope.meter.refusal !== null) return;
      if (declarations !== null) use = { kind: "merged-slot", type: projected.selected, declarations };
    }
  }
  const tupleResult = resultSyntax !== undefined && answer?.typeSource !== undefined && scope.shape.isTuple(answer.type)
    && (answer.typeSource === resultSyntax || answer.typeSource === unparenthesizedType(scope, resultSyntax));
  if (scope.meter.refusal !== null) return;
  const authored = resultSyntax !== undefined && (tupleResult || answer?.typeSource === resultSyntax &&
    (resultKind === "KindArrayType" || resultKind === "KindUnionType" || resultKind === "KindIntersectionType" ||
      resultKind === "KindTypeReference" || resultKind === "KindMappedType"))
    ? referenceTo(scope, program, resultSyntax) : null;
  if (scope.meter.refusal !== null) return;
  const result = enqueueRawType(scope, answer, resultPosition, method === null ? operator ?? authored ?? originalUse ?? direct : null, use, null);
  scope.tables.signatures[id] = {
    id, target, owner: draft.retainedOwner, declaration, kind, typeParameters: available(typeParameters), receiver: available(receiver), parameters,
    result: available(result), composition: null,
  };
}

function qualifiedStorageAnnotation(scope: CaptureScope, declaration: Node | undefined, selected: ResolvedSourceTypeInfo | undefined): Node | null {
  if (!scope.sourcePrimitiveFacts || declaration === undefined || selected === undefined || selected.causes.length !== 0
    || !admit(scope, "edges")) return null;
  const kind = scope.checked.ast.kindName(declaration);
  if (kind !== "KindParameter" && kind !== "KindVariableDeclaration") return null;
  const annotation = scope.checked.ast.typeNode(declaration);
  if (annotation === undefined) return null;
  const answer = sourceType(scope, { kind: "annotation", node: annotation });
  return answer?.type === selected.type && answer.causes.length === 0 ? annotation : null;
}

function capturedStorage(scope: CaptureScope, node: Node, occurrence: RawNodeRef, assignment: Node | null): RawStorageCapture | null {
  if (!admit(scope, "facts")) return null;
  const outcome = scope.checker.acquireResolvedStorage(node, nativeCaptureAdmission(scope));
  if (outcome.kind === "refused") {
    if (outcome.stop !== scope.meter.refusal)
      return throwInvariant(invariant("A storage acquisition must retain its actual first capture refusal."));
    return null;
  }
  if (outcome.kind === "unavailable") return { node: occurrence, fact: notProvided() };
  const selected = outcome.value;
  const expression = referenceTo(scope, scope.program, selected.expression);
  if (scope.meter.refusal !== null) return null;
  const storageExpression = referenceTo(scope, scope.program, selected.storageExpression);
  if (scope.meter.refusal !== null) return null;
  const declaration = selected.declaration === undefined ? null : referenceTo(scope, scope.program, selected.declaration);
  if (scope.meter.refusal !== null) return null;
  if (expression === null || expression.module !== occurrence.module || expression.node !== occurrence.node || storageExpression === null)
    return throwInvariant(invariant("A captured storage answer must retain its actual expression and storage syntax."));
  const symbol = selected.symbol === undefined ? null : rawSymbol(scope, selected.symbol);
  if (selected.symbol !== undefined && symbol === null) return null;
  const written = qualifiedStorageAnnotation(scope, selected.declaration, selected.type);
  if (scope.meter.refusal !== null) return null;
  const type = rawType(scope, () => selected.type, component(scope, occurrence, null), written);
  if (type === null) return null;
  if (assignment !== null && written !== null && selected.writable) {
    if (!admit(scope, "facts", scope.rootAssignmentAnnotations === null ? 2 : 1)) return null;
    (scope.rootAssignmentAnnotations ??= new Map()).set(assignment, written);
  }
  return { node: occurrence, fact: available({ expression, storageExpression, declaration, symbol, type, writable: selected.writable }) };
}

function inferredStorageAlias(scope: CaptureScope, node: Node, answer: ResolvedSourceTypeInfo | undefined): RawNodeRef | null {
  const ast = scope.checked.ast;
  const declaration = ast.as.AsVariableDeclaration(node);
  if (declaration === undefined || declaration.Type !== undefined || declaration.Initializer === undefined || answer === undefined
    || answer.causes.length !== 0 || !admit(scope, "edges")) return null;
  const type = answer.type;
  if (type.alias === undefined || !admit(scope, "edges")) return null;
  const application = nativeAliasApplication(scope, type, scope.shape.acquireTypeAliasApplication);
  if (scope.meter.refusal !== null) return null;
  if (application === undefined || application.result !== type || application.bindings.length !== 0
    || ast.kindName(application.declaration) !== "KindTypeAliasDeclaration" || ast.kindName(application.typeNode) !== "KindTypeLiteral"
    || ast.typeNode(application.declaration) !== application.typeNode || !admit(scope, "edges")) return null;
  return referenceTo(scope, scope.program, application.declaration);
}

function requiredCallReference(scope: CaptureScope, node: Node): RawNodeRef | null {
  const reference = referenceTo(scope, scope.program, node);
  if (reference !== null || scope.meter.refusal !== null) return reference;
  return throwInvariant(invariant("A call or signature association must retain its actual source node."));
}

type SelectedCall = Extract<ResolvedCallSelectionEvidence, { readonly kind: "applicable" }>["selection"];
type CallbackResult = Extract<ResolvedCallInferenceContribution["sourcePath"][number], { readonly kind: "callable-result" }>;

function nativeStringSearchOf(scope: CaptureScope, info: Extract<ResolvedSourceCallInfo, { readonly kind: "applicable" }>,
  declaration: RawNodeRef | null | undefined): RawNodeRef | null {
  if (OpenedProgram.sourceProfile(scope.program).stringSearch !== "ordinal-utf16" || declaration == null
    || OpenedProgram.file(scope.program, declaration.module)?.bundledLibrary !== true || info.optionalChain) return null;
  if (!admit(scope, "edges", 4)) return null;
  const { ast } = scope.checked;
  const { application, calleeAccess, sourceArguments, arguments: arguments_, parameters } = info.selection;
  const subject = application.receiver;
  const method = admittedTypeUse(scope, declaration);
  if (method === undefined || subject === undefined || application.kind !== "call" || calleeAccess?.kind !== "property"
    || calleeAccess.expression !== application.callee.expression || calleeAccess.receiver.expression !== subject.expression
    || method !== application.signatureShape.declaration || method !== application.callee.selectedDeclaration
    || method !== calleeAccess.selectedDeclaration || ast.kindName(method) !== "KindMethodSignature") return null;
  if (!admit(scope, "edges", 4)) return null;
  const access = ast.as.AsPropertyAccessExpression(calleeAccess.expression);
  const owner = ast.parent(method);
  const name = ast.name(owner);
  const member = capturedPropertyKey(scope, ast.name(method));
  if (access?.Expression !== subject.expression || owner === undefined || ast.kindName(owner) !== "KindInterfaceDeclaration"
    || name === undefined || member?.kind !== "text" || member.value !== "indexOf") return null;
  const source = sourceType(scope, { kind: "expression", node: subject.expression });
  if (source === undefined || source.causes.length !== 0 || !admit(scope, "edges", 4) || !scope.shape.isStringLike(source.type)) return null;
  const ownerSymbol = scope.checker.getSymbolAtLocation(name);
  if (ownerSymbol === undefined || ownerSymbol !== scope.checker.getTypeSymbol(subject.type)
    || ownerSymbol !== scope.checker.getTypeSymbol(scope.shape.getApparentType(source.type))
    || !scope.shape.isNumberLike(info.resultType)) return null;
  if (!admit(scope, "edges", 3)) return null;
  const [needle, start] = parameters;
  if (parameters.length !== 2 || needle?.parameterIndex !== 0 || start?.parameterIndex !== 1
    || needle.rest || start.rest || needle.acceptsOmission || !start.acceptsOmission
    || needle.selectedType === undefined || start.selectedType === undefined
    || !scope.shape.isStringLike(needle.selectedType) || !scope.shape.isNumberLike(scope.shape.getNonNullableType(start.selectedType) ?? start.selectedType)
    || sourceArguments.length < 1 || sourceArguments.length > 2 || arguments_.values.length !== sourceArguments.length) return null;
  for (let index = 0; index < sourceArguments.length; ++index) {
    if (!admit(scope, "edges")) return null;
    const argument = arguments_.values[index];
    if (argument?.sourceForm !== "value" || argument.sourceArgument !== sourceArguments[index]
      || argument.parameterForm !== "parameter" || argument.parameterIndex !== index) return null;
  }
  return admit(scope, "facts") ? declaration : null;
}

function capturedCallbackResult(scope: CaptureScope, step: CallbackResult, type: Type, root: RawNodeRef,
  prefix: RawComponentId | null): { readonly type: Type; readonly row: RawTypeId } | null {
  if (!admit(scope, "edges", 2) || step.owner !== type || step.signatureKind !== "call") return null;
  const inventory = scope.shape.getStructuredInventory(type, nativeCaptureAdmission(scope));
  if (inventory.kind !== "complete") return null;
  const { signatures, callSignatureCount } = inventory.value;
  for (let position = 0; position < callSignatureCount; position += 1) {
    if (!admit(scope, "edges")) return null;
    const actual = signatures[position];
    if (actual !== step.signature) continue;
    if (!admit(scope, "edges") || scope.checker.getSignatureDeclaration(actual) !== step.declaration) return null;
    const checked = sourceType(scope, { kind: "signature-return", signature: actual });
    if (checked === undefined || checked.causes.length !== 0) return null;
    const signature = rawSignature(scope, actual, root, "call");
    if (signature === null) return null;
    const row = rawType(scope, () => checked, component(scope, root, { kind: "result", signature }, prefix), null);
    return row === null ? null : { type: checked.type, row };
  }
  return null;
}

function callbackArgumentContribution(scope: CaptureScope, selected: ResolvedCheckedCallCandidateEvidence,
  contribution: ResolvedCallInferenceContribution, original: RawSignatureId, callee: Node,
  parameter: RawNodeRef): RawInferenceContribution | null {
  const { origin, sourcePath, formalPath, sourceRootType, formalRootType, typeParameter } = contribution;
  if (origin.kind !== "argument" || sourcePath.length !== 1 || formalPath.length !== 1 || !admit(scope, "edges", 3)) return null;
  const argument = selected.arguments.kind === "available" ? selected.arguments.values[origin.effectiveArgumentIndex] : undefined;
  const sourceStep = sourcePath[0];
  const formalStep = formalPath[0];
  if (sourceStep?.kind !== "callable-result" || formalStep?.kind !== "callable-result"
    || argument?.sourceForm !== "value" || argument.parameterForm !== "parameter"
    || argument.sourceArgument !== origin.subject || argument.effectiveArgument !== origin.subject
    || argument.parameterIndex !== origin.parameterIndex || argument.selectedArgumentType !== sourceRootType) return null;
  const source = sourceType(scope, { kind: "expression", node: origin.subject });
  if (source?.type !== sourceRootType || source.causes.length !== 0) return null;
  const originalParameters = signatureParameters(scope, selected.application.signature);
  if (originalParameters === null || !admit(scope, "edges") || originalParameters[origin.parameterIndex]?.type !== formalRootType) return null;
  const subject = requiredCallReference(scope, origin.subject);
  const declared = requiredCallReference(scope, callee);
  if (subject === null || declared === null) return null;
  const from = capturedCallbackResult(scope, sourceStep, sourceRootType, subject, null);
  if (from === null) return null;
  const formal = component(scope, declared, { kind: "parameter", signature: original, index: origin.parameterIndex });
  if (formal === null) return null;
  const to = capturedCallbackResult(scope, formalStep, formalRootType, declared, formal);
  if (to?.type !== typeParameter) return null;
  return { declaration: parameter, origin: { kind: "argument", subject, effectiveArgumentIndex: origin.effectiveArgumentIndex,
    parameterIndex: origin.parameterIndex }, source: from.row, formal: to.row, contextualSource: null };
}

function contributedFormalArm(scope: CaptureScope, application: ResolvedCheckedCallCandidateEvidence["application"],
  contribution: ResolvedCallInferenceContribution): { readonly member: Type; readonly index: number | null } | null | undefined {
  if (contribution.sourcePath.length !== 0) return undefined;
  const { origin, formalPath, formalRootType } = contribution;
  if (formalPath.length === 0) return null;
  if (origin.kind !== "argument" || formalPath.length !== 1 || !admit(scope, "edges")) return undefined;
  const projection = formalPath[0];
  if (projection?.kind !== "union-member" || projection.owner !== formalRootType || projection.member !== contribution.typeParameter
    || !admit(scope, "edges"))
    return undefined;
  const parameter = application.signatureShape.parameters[origin.parameterIndex];
  const declaration = parameter?.declaration;
  const ast = scope.checked.ast;
  if (parameter?.index !== origin.parameterIndex || parameter.rest || !parameter.optional ||
    declaration === undefined || ast.parent(declaration) !== application.signatureShape.declaration ||
    ast.kindName(declaration) !== "KindParameter") return undefined;
  const formal = ast.as.AsParameterDeclaration(declaration);
  const annotation = formal?.Type;
  if (formal === undefined || formal.DotDotDotToken !== undefined ||
    (formal.Initializer === undefined) === (formal.QuestionToken === undefined) ||
    annotation === undefined || !admit(scope, "edges"))
    return undefined;
  const written = sourceType(scope, { kind: "annotation", node: annotation });
  if (written?.type !== projection.member || written.causes.length !== 0) return undefined;
  const arms = undefinedUnionArms(scope, formalRootType);
  if (arms?.value !== projection.member || !Object.is(arms.valueIndex, projection.index)) return undefined;
  return { member: arms.value, index: formal.Initializer === undefined ? arms.valueIndex : null };
}

function contextualResultContribution(scope: CaptureScope, contribution: ResolvedCallInferenceContribution,
  caller: RawNodeRef, callee: RawNodeRef, signature: RawSignatureId, original: Signature, contextual: ResolvedSourceTypeInfo | undefined,
  contextualTuple: Node | null, returned: AppliedTupleResult | null): { readonly source: RawTypeId; readonly formal: RawTypeId; readonly contextualSource: RawTypeId } | null {
  const { sourcePath, formalPath, formalRootType, sourceRootType } = contribution;
  if (contextual === undefined || contextual.causes.length !== 0 || sourcePath.length === 0
    || sourcePath.length !== formalPath.length) return null;
  if (returned?.original !== formalRootType) {
    if (!admit(scope, "edges") || formalPath[0]?.kind !== "type-argument" && formalPath[0]?.kind !== "element") return null;
    const checked = sourceType(scope, { kind: "signature-return", signature: original });
    if (checked?.type !== formalRootType || checked.causes.length !== 0) return null;
  }
  const selected = component(scope, caller, { kind: "inference-context", signature });
  if (selected === null) return null;
  const projected = matchingInferenceProjection(scope, contribution, caller, callee, selected, component(scope, callee, { kind: "result", signature }));
  if (projected === null) return null;
  const syntax = contextual.type === sourceRootType ? contextualTuple
    : contextualTuple === null ? null : tupleAnnotationOf(scope, sourceRootType, contextualTuple) ?? null;
  if (scope.meter.refusal !== null) return null;
  const contextualSource = rawType(scope, () => withoutTypeCause(sourceRootType), selected, syntax, null, null, syntax !== null);
  return contextualSource === null ? null : { ...projected, contextualSource };
}

function matchingInferenceProjection(scope: CaptureScope, contribution: ResolvedCallInferenceContribution,
  caller: RawNodeRef, callee: RawNodeRef, sourceRoot: RawComponentId | null, formalRoot: RawComponentId | null):
  { readonly source: RawTypeId; readonly formal: RawTypeId } | null {
  const { sourcePath, formalPath, sourceRootType, formalRootType, typeParameter } = contribution;
  if (sourcePath.length === 0 || sourcePath.length !== formalPath.length) return null;
  let source = sourceRoot;
  let formal = formalRoot;
  let sourceLeaf = sourceRootType;
  let formalLeaf = formalRootType;
  for (let position = 0; position < sourcePath.length; position += 1) {
    if (formal === null || !admit(scope, "edges", 4)) return null;
    const from = sourcePath[position];
    const to = formalPath[position];
    if (from?.kind !== "tuple" && from?.kind !== "type-argument" && from?.kind !== "element" || to?.kind !== from.kind
      || from.owner !== sourceLeaf || to.owner !== formalLeaf) return null;
    let step: RawComponentStep;
    if (from.kind === "element") {
      const sourceArray = scope.shape.acquireNativeArrayType(sourceLeaf, nativeCaptureAdmission(scope));
      if (sourceArray.kind === "refused" && sourceArray.stop !== scope.meter.refusal)
        return throwInvariant(invariant("A native array contribution must retain its original admission refusal."));
      if (sourceArray.kind !== "complete") return null;
      const formalArray = scope.shape.acquireNativeArrayType(formalLeaf, nativeCaptureAdmission(scope));
      if (formalArray.kind === "refused" && formalArray.stop !== scope.meter.refusal)
        return throwInvariant(invariant("A native array contribution must retain its original admission refusal."));
      if (formalArray.kind !== "complete") return null;
      step = { kind: "element" };
      sourceLeaf = sourceArray.value.element;
      formalLeaf = formalArray.value.element;
    } else if (to.kind === "element" || from.index !== to.index || !Number.isSafeInteger(from.index) || from.index < 0 || Object.is(from.index, -0)) {
      return null;
    } else if (from.kind === "tuple") {
      const sourceSlot = scope.shape.getTupleInfo(sourceLeaf)?.elements[from.index];
      const formalSlot = scope.shape.getTupleInfo(formalLeaf)?.elements[to.index];
      if (sourceSlot?.elementKind !== "required" || formalSlot?.elementKind !== "required") return null;
      step = { kind: "tuple-element", index: from.index };
      sourceLeaf = sourceSlot.type;
      formalLeaf = formalSlot.type;
    } else {
      const slot = matchingDeclaredTypeArgument(scope, sourceLeaf, formalLeaf, from.index);
      if (slot === null) return null;
      step = { kind: "type-argument", declaration: slot.declaration, index: from.index };
      sourceLeaf = slot.source;
      formalLeaf = slot.formal;
    }
    source = component(scope, caller, step, source);
    if (source === null) return null;
    formal = component(scope, callee, step, formal);
    if (formal === null) return null;
  }
  if (formalLeaf !== typeParameter) return null;
  const from = rawType(scope, () => withoutTypeCause(sourceLeaf), source, null);
  const to = rawType(scope, () => withoutTypeCause(formalLeaf), formal, null);
  return from === null || to === null ? null : { source: from, formal: to };
}

function matchingDeclaredTypeArgument(scope: CaptureScope, source: Type, formal: Type, index: number):
  { readonly declaration: RawNodeRef; readonly source: Type; readonly formal: Type } | null {
  if (!admit(scope, "edges", 3)) return null;
  const target = scope.shape.getTypeReferenceTarget(formal);
  if (target === undefined || scope.shape.getTypeReferenceTarget(source) !== target) return null;
  const symbol = scope.checker.getTypeSymbol(target);
  if (!admit(scope, "edges", 3)) return null;
  const ast = scope.checked.ast;
  if (symbol === undefined) return null;
  let declaration = scope.checker.getSymbolValueDeclaration(symbol);
  const kind = ast.kindName(declaration);
  if (kind !== "KindClassDeclaration" && kind !== "KindClassExpression") {
    if (!admit(scope, "edges")) return null;
    const declarations = scope.checker.getSymbolDeclarations(symbol);
    if (declarations.length !== 1 || ast.kindName(declarations[0]) !== "KindInterfaceDeclaration") return null;
    declaration = declarations[0];
  }
  if (declaration === undefined) return null;
  const parameter = ast.typeParameters(declaration)[index];
  if (parameter === undefined || ast.kindName(parameter) !== "KindTypeParameter" || ast.parent(parameter) !== declaration) return null;
  if (!admit(scope, "edges", 4)) return null;
  const actual = scope.shape.getTypeReferenceArgumentInfos(source)?.[index];
  const original = scope.shape.getTypeReferenceArgumentInfos(formal)?.[index];
  if (actual?.scope !== "local" || original?.scope !== "local" || actual.parameter !== original.parameter) return null;
  const name = ast.name(parameter);
  const binder = name === undefined ? undefined : scope.checker.getSymbolAtLocation(name);
  if (binder === undefined || scope.checker.getTypeSymbol(original.parameter) !== binder) return null;
  const occurrence = requiredCallReference(scope, parameter);
  if (occurrence === null || !admit(scope, "facts")) return null;
  return { declaration: occurrence, source: actual.argument, formal: original.argument };
}

function captureInterfaceCallBindings(scope: CaptureScope, selected: SelectedCall, invocation: RawNodeRef, signature: RawSignatureId):
  Extract<RawCallReceiverBindings, { readonly kind: "interface" }> | null {
  if (!admit(scope, "edges")) return null;
  const { application } = selected;
  const cached = scope.tables.callReads?.get(application.invocation);
  const prepared = cached?.call.kind === "applicable" && cached.call.selection === selected && cached.interfaceBinding !== null
    ? cached.interfaceBinding : prepareInterfaceCall(scope, selected, application.invocation, application.callee.expression);
  if (prepared === null) {
    if (scope.meter.refusal !== null) return null;
    return throwInvariant(invariant("An interface application requires its actual qualified receiver bindings."));
  }
  if (!admit(scope, "facts", 2)) return null;
  const fragment = requiredCallReference(scope, prepared.fragment);
  const group = retainInterfaceGroup(scope, prepared.application);
  if (fragment === null || group === null) return null;
  const arguments_: RawTypeArgument[] = [];
  for (let index = 0; index < prepared.rows.length; index += 1) {
    if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
    const row = prepared.rows[index];
    if (row === undefined) return throwInvariant(invariant("An interface binding must retain each actual lexical parameter."));
    const parameter = requiredCallReference(scope, row.declaration);
    if (parameter === null) return null;
    const position = component(scope, invocation, { kind: "type-argument", declaration: parameter, index });
    if (position === null) return null;
    const tuple = scope.shape.isTuple(row.argument);
    if (tuple && !admit(scope, "facts")) return null;
    const projection: ProjectedOperandUse | null = tuple ? { kind: "projected-operand", role: "interface-call-binding",
      type: row.argument, invocation, parameter, ordinal: index } : null;
    const argument = rawType(scope, () => withoutTypeCause(row.argument), position, null, projection);
    if (argument === null) return null;
    arguments_.push({ parameter, declaration: parameter, argument: available(argument), scope: row.scope,
      explicitTypeNode: null, defaultTypeNode: null });
  }
  let self: Extract<RawCallReceiverBindings, { readonly kind: "interface" }>["self"] = null;
  if (prepared.self !== undefined) {
    if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
    const operand = scope.checked.ast.kindName(prepared.declarationSignature.declaration) === "KindCallSignature"
      ? application.callee : application.receiver;
    if (prepared.self === operand?.type) self = { kind: "operand" };
    else {
      const mapped = prepared.self;
      const position = component(scope, invocation, { kind: "receiver", signature });
      const type = rawType(scope, () => withoutTypeCause(mapped), position, null);
      if (type === null) return null;
      self = { kind: "mapped", type };
    }
  }
  return { kind: "interface", fragment, group, arguments: arguments_, self };
}

function captureSelectedBindings(scope: CaptureScope, selected: ResolvedCheckedCallCandidateEvidence, invocation: RawNodeRef, original: RawSignatureId,
  applicability: "applicable" | "rejected", contextual: ResolvedSourceTypeInfo | undefined, contextualTuple: Node | null, tuple: AppliedTupleResult | null): {
  readonly arguments: readonly RawTypeArgument[];
  readonly classOwner: RawNodeRef | null;
  readonly declaringApplication: RawTypeId | null;
  readonly classArguments: readonly RawTypeArgument[];
  readonly contributions: RawFact<readonly RawInferenceContribution[]>;
} | null {
  const { application } = selected;
  const parameters = application.signature.typeParameters;
  const nativeArguments = application.signatureTypeArguments;
  const selectedClass = application.class;
  const constructor = application.kind === "construct" && selectedClass !== undefined;
  const inferenceContributions = applicability === "applicable" ? selected.inferenceContributions : null;
  const availableContributions = inferenceContributions?.kind === "available" ? inferenceContributions : null;
  const nativeContributions = availableContributions?.contributions ?? [];
  const ast = scope.checked.ast;
  const declared = application.signatureShape.declaration;
  const originalNodes = declared === undefined ? [] : ast.typeParameters(declared);
  const authored = ast.typeArguments(application.invocation);
  if (constructor ? nativeArguments.length !== 0 || selectedClass.typeArguments.length !== parameters.length
    || authored.length > selectedClass.typeArguments.length : nativeArguments.length !== parameters.length || authored.length > nativeArguments.length)
    return throwInvariant(invariant("A selected application must retain its complete original signature bindings."));
  if (nativeContributions.length !== 0 && !admit(scope, "edges")) return null;
  const binders = nativeContributions.length === 0 ? null : new Map<Type, RawNodeRef>();
  const vector = (role: "class" | "signature", rows: typeof nativeArguments, written: readonly (Node | undefined)[],
    declarations: readonly (Node | undefined)[], types: readonly (Type | undefined)[] | null): readonly RawTypeArgument[] | null => {
    const captured: RawTypeArgument[] = [];
    for (let index = 0; index < rows.length; index += 1) {
      if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
      const binding = rows[index];
      if (binding === undefined || binding.typeParameter === undefined
        || types !== null && binding.typeParameter !== types[index] || binding.declaration === undefined
        || binding.declaration !== declarations[index] || ast.kindName(binding.declaration) !== "KindTypeParameter"
        || binding.checkedArgument === undefined || binding.explicitTypeNode !== written[index])
        return throwInvariant(invariant(`A selected ${role} binding must retain its actual original parameter and argument.`));
      if (binding.defaultTypeNode !== undefined && (binding.explicitTypeNode !== undefined
        || ast.as.AsTypeParameterDeclaration(binding.declaration)?.DefaultType !== binding.defaultTypeNode))
        return throwInvariant(invariant("A selected default type argument must retain the original parameter's default."));
      const parameter = requiredCallReference(scope, binding.declaration);
      if (parameter === null) return null;
      const authoredNode = binding.explicitTypeNode ?? binding.defaultTypeNode;
      const argumentNode = authoredNode === undefined ? null : requiredCallReference(scope, authoredNode);
      if (authoredNode !== undefined && argumentNode === null) return null;
      const argument = rawType(scope, () => withoutTypeCause(binding.checkedArgument),
        component(scope, invocation, { kind: "type-argument", declaration: parameter, index }), argumentNode);
      if (argument === null) return null;
      binders?.set(binding.typeParameter, parameter);
      captured.push({ parameter, declaration: parameter, argument: available(argument), scope: "local",
        explicitTypeNode: binding.explicitTypeNode === undefined ? null : argumentNode,
        defaultTypeNode: binding.defaultTypeNode === undefined ? null : argumentNode });
    }
    return captured;
  };
  let classOwner: RawNodeRef | null = null;
  let declaringApplication: RawTypeId | null = null;
  let classArguments: readonly RawTypeArgument[] = [];
  if (selectedClass !== undefined) {
    if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
    const classDeclaration = selectedClass.declaration;
    if (ast.kindName(classDeclaration) !== "KindClassDeclaration" && ast.kindName(classDeclaration) !== "KindClassExpression")
      return throwInvariant(invariant("The selected class must retain its actual authored declaration."));
    classOwner = requiredCallReference(scope, classDeclaration);
    if (classOwner === null) return null;
    const qualifier = application.kind === "call" ? application.receiver : undefined;
    let valueFacet = false;
    if (qualifier !== undefined) {
      if (!admit(scope, "edges")) return null;
      if (declared !== undefined && ast.kindName(declared) === "KindFunctionType") {
        if (!admit(scope, "edges", 3)) return null;
        const field = application.callee.selectedDeclaration;
        if (field !== undefined && ast.parent(declared) === field && ast.typeNode(field) === declared) {
          const parent = ast.parent(field);
          if (ast.kindName(field) === "KindPropertyDeclaration" && parent === classDeclaration) {
            if (lexicalTypeSource(scope, field) === null) return null;
          } else if (ast.kindName(field) === "KindParameter" && parent !== undefined
            && ast.kindName(parent) === "KindConstructor" && ast.parent(parent) === classDeclaration) {
            if (lexicalTypeSource(scope, field) === null || lexicalTypeSource(scope, parent) === null) return null;
          }
        }
      }
      const type = qualifier.type;
      const symbol = scope.checker.getTypeSymbol(type);
      valueFacet = symbol !== undefined && scope.checker.getSymbolValueDeclaration(symbol) === classDeclaration
        && scope.checker.getTypeOfSymbol(symbol) === type;
    }
    if (!valueFacet) {
      const declaredParameters = ast.typeParameters(classDeclaration);
      if (selectedClass.typeArguments.length !== declaredParameters.length)
        return throwInvariant(invariant("The selected class must retain every actual declared type argument."));
      const captured = vector("class", selectedClass.typeArguments, constructor ? authored : [], declaredParameters, constructor ? parameters : null);
      if (captured === null) return null;
      classArguments = captured;
    }
    if (qualifier !== undefined && qualifier.type !== selectedClass.application) {
      if (!admit(scope, "edges")) return null;
      const position = component(scope, invocation, { kind: "receiver", signature: original });
      if (position === null) return null;
      declaringApplication = rawType(scope, () => withoutTypeCause(selectedClass.application), position, null);
      if (declaringApplication === null) return null;
    }
  }
  const arguments_ = vector("signature", nativeArguments, constructor ? [] : authored, originalNodes, constructor ? null : parameters);
  if (arguments_ === null) return null;
  const contributions: RawInferenceContribution[] = [];
  for (let index = 0; index < nativeContributions.length; index += 1) {
    if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
    const contribution = nativeContributions[index];
    if (contribution === undefined)
      return throwInvariant(invariant("A selected inference contribution inventory must be dense."));
    const { origin } = contribution;
    if (origin.kind !== "argument" && origin.kind !== "contextual-result")
      throw new TypeError("front: projected, tail or receiver inference contribution capture is not implemented");
    const parameter = binders?.get(contribution.typeParameter);
    if (parameter === undefined || declared === undefined)
      return throwInvariant(invariant("A selected inference contribution must name an actual original signature parameter."));
    if (origin.kind === "argument") {
      const argument = selected.arguments.kind === "available" ? selected.arguments.values[origin.effectiveArgumentIndex] : undefined;
      if (argument?.sourceArgument !== origin.subject || argument.parameterIndex !== origin.parameterIndex)
        return throwInvariant(invariant("An inference contribution must retain its actual selected argument association."));
      if (contribution.sourcePath.length !== 0 && contribution.formalPath.length !== 0) {
        if (!admit(scope, "edges")) return null;
        const first = contribution.sourcePath[0]?.kind;
        if (first === "callable-result") {
          const projected = callbackArgumentContribution(scope, selected, contribution, original, declared, parameter);
          if (projected === null) {
            if (scope.meter.refusal !== null) return null;
            throw new TypeError("front: a callback result contribution requires its actual callable argument and formal.");
          }
          contributions.push(projected);
          continue;
        }
        if ((first === "type-argument" || first === "element") && contribution.formalPath[0]?.kind === first) {
          if (!admit(scope, "edges", 2)) return null;
          const formal = application.signatureShape.parameters[origin.parameterIndex]?.declaration;
          const annotation = formal === undefined ? undefined : ast.typeNode(formal);
          const written = annotation === undefined ? undefined : sourceType(scope, { kind: "annotation", node: annotation });
          if (scope.meter.refusal !== null) return null;
          if (argument.sourceForm !== "value" || argument.parameterForm !== "parameter" || argument.selectedArgumentType !== contribution.sourceRootType
            || formal === undefined || ast.parent(formal) !== declared || written?.type !== contribution.formalRootType || written.causes.length !== 0)
            return throwInvariant(invariant("A projected argument contribution requires its actual authored argument and formal type roots."));
          const subject = requiredCallReference(scope, origin.subject);
          const declaration = requiredCallReference(scope, declared);
          if (subject === null || declaration === null) return null;
          const prefix = component(scope, declaration, { kind: "parameter", signature: original, index: origin.parameterIndex });
          const projected = matchingInferenceProjection(scope, contribution, subject, declaration, null, prefix);
          if (projected === null) {
            if (scope.meter.refusal !== null) return null;
            throw new TypeError("front: a projected argument contribution requires its actual declaration and selected component slots");
          }
          contributions.push({ declaration: parameter, origin: { ...origin, subject }, ...projected, contextualSource: null });
          continue;
        }
      }
    } else if (origin.subject !== application.invocation)
      return throwInvariant(invariant("A contextual-result contribution must retain its original invocation."));
    if (origin.kind === "contextual-result" && contribution.sourcePath.length !== 0) {
      const declaration = requiredCallReference(scope, declared);
      if (declaration === null) return null;
      const projected = contextualResultContribution(scope, contribution, invocation, declaration, original, application.signature,
        contextual, contextualTuple, tuple);
      if (projected === null) {
        if (scope.meter.refusal !== null) return null;
        throw new TypeError("front: contextual inference requires its actual matching result slots");
      }
      contributions.push({ declaration: parameter, origin: { kind: "contextual-result", subject: invocation }, ...projected });
      continue;
    }
    const arm = contributedFormalArm(scope, application, contribution);
    if (arm === undefined) {
      if (scope.meter.refusal !== null) return null;
      throw new TypeError("front: projected, tail or receiver inference contribution capture is not implemented");
    }
    const subject = requiredCallReference(scope, origin.subject);
    if (subject === null) return null;
    const declaration = requiredCallReference(scope, declared);
    if (declaration === null) return null;
    const source = rawType(scope, () => withoutTypeCause(contribution.sourceRootType), component(scope, subject, null), null);
    if (source === null) return null;
    const selector = component(scope, declaration, origin.kind === "argument"
      ? { kind: "parameter", signature: original, index: origin.parameterIndex } : { kind: "result", signature: original });
    if (selector === null) return null;
    const armIndex = arm?.index ?? null;
    if (armIndex !== null && !admit(scope, "edges")) return null;
    const position = armIndex === null ? selector : component(scope, declaration, { kind: "union-member", index: armIndex }, selector);
    const formal = rawType(scope, () => withoutTypeCause(arm === null ? contribution.formalRootType : arm.member), position, null);
    if (formal === null) return null;
    contributions.push({ declaration: parameter, origin: { ...origin, subject }, source, formal, contextualSource: null });
  }
  return { arguments: arguments_, classOwner, declaringApplication, classArguments,
    contributions: availableContributions === null ? notProvided() : available(contributions) };
}

function captureCallOrder(scope: CaptureScope, invocation: RawNodeRef, signatures: readonly (Signature | undefined)[],
  kind: "call" | "construct", selected: Signature | null, prepared: SelectedMethodResult | null = null):
  { readonly order: readonly RawSignatureId[]; readonly position: number | null } | null {
  const order: RawSignatureId[] = [];
  let position: number | null = null;
  for (let index = 0; index < signatures.length; index += 1) {
    if (!admit(scope, "edges")) return null;
    const signature = signatures[index];
    if (signature === undefined) return throwInvariant(invariant("A call's declaration order must be dense."));
    if (signature === selected) {
      if (position !== null) return throwInvariant(invariant("An applicable call must select exactly one declared position."));
      position = index;
    }
    const captured = rawSignature(scope, signature, invocation, kind, null, signature === selected ? prepared : null);
    if (captured === null) return null;
    order.push(captured);
  }
  return { order, position };
}

function baseConstructorOwner(scope: CaptureScope, application: ResolvedCheckedCallCandidateEvidence["application"]): RawNodeRef | null {
  if (!admit(scope, "edges", 2)) return null;
  const ast = scope.checked.ast;
  const expression = application.callee.expression;
  const actual = ast.as.AsCallExpression(application.invocation);
  if (actual?.Expression !== expression || ast.kindName(expression) !== "KindSuperKeyword" || application.receiver !== undefined)
    return throwInvariant(invariant("Base initialization requires its actual checked super occurrence."));
  const symbol = scope.checker.getTypeSymbol(application.callee.type);
  const base = scope.checker.getSymbolValueDeclaration(symbol);
  const kind = ast.kindName(base);
  if (base === undefined || kind !== "KindClassDeclaration" && kind !== "KindClassExpression")
    return throwInvariant(invariant("Base initialization requires the actual checked base class value."));
  return requiredCallReference(scope, base);
}

function isBaseInitialization(scope: CaptureScope, invocation: Node): boolean {
  const ast = scope.checked.ast;
  return ast.kindName(ast.as.AsCallExpression(invocation)?.Expression) === "KindSuperKeyword";
}

function capturedApplication(kind: "call" | "construct", invocation: RawNodeRef, callee: RawNodeRef,
  receiver: RawNodeRef | null, signature: RawSignatureId, base: RawNodeRef | null,
  binding: NonNullable<ReturnType<typeof captureSelectedBindings>>,
  interfaceBindings: Extract<RawCallReceiverBindings, { readonly kind: "interface" | "unavailable-interface" }> | null): RawApplication {
  if (base !== null) {
    if (kind !== "call" || receiver !== null || binding.classOwner !== null || binding.declaringApplication !== null
      || binding.classArguments.length !== 0 || binding.arguments.length !== 0 || interfaceBindings !== null)
      return throwInvariant(invariant("A base initializer obtains its bound class from the actual applied constructor, not call arguments."));
    return { kind: "base-initialization", invocation, callee, receiver, signature, classOwner: base };
  }
  if (kind === "construct") {
    if (binding.declaringApplication !== null || interfaceBindings !== null || binding.arguments.length !== 0)
      return throwInvariant(invariant("A construction carries its class arguments without a call receiver qualification."));
    return { kind, invocation, callee, receiver, signature, classOwner: binding.classOwner, classArguments: binding.classArguments };
  }
  if (interfaceBindings !== null && binding.classOwner !== null)
    return throwInvariant(invariant("A receiver call must have one actual declaring application."));
  const receiverBindings: RawCallReceiverBindings = interfaceBindings
    ?? (binding.classOwner === null ? { kind: "unqualified" } : { kind: "class", owner: binding.classOwner,
      application: binding.declaringApplication, arguments: binding.classArguments });
  return { kind, invocation, callee, receiver, signature, receiverBindings, signatureArguments: binding.arguments };
}

function captureRejectedEndpoint(scope: CaptureScope, candidate: ResolvedCheckedCallCandidateEvidence,
  invocation: RawNodeRef, signature: RawSignatureId, endpoint: ResolvedCheckedComponentEvidence, pairedArgument: number | null): RawComponentId | null {
  if (!admit(scope, "edges")) return null;
  const { application } = candidate;
  const root = endpoint.root;
  if (endpoint.application !== application || root.node !== application.invocation || endpoint.path.length !== 0
    || endpoint.type !== root.type || root.kind !== "call-argument" && root.kind !== "call-parameter"
    || !Number.isSafeInteger(root.index) || root.index < 0 || Object.is(root.index, -0))
    throw new TypeError("front: a rejected application requires actual direct call endpoint evidence");
  let annotation: Node | null = null;
  let literal: LiteralTupleUse | null = null;
  if (root.kind === "call-parameter") {
    if (!admit(scope, "edges")) return null;
    const selected = application.signatureShape.parameters[root.index];
    if (selected?.index !== root.index)
      return throwInvariant(invariant("A rejected application must retain its actual original formal."));
    const written = selected.declaration === undefined ? undefined : scope.checked.ast.typeNode(selected.declaration);
    const checked = written === undefined ? undefined : sourceType(scope, { kind: "annotation", node: written });
    if (checked?.type === endpoint.type && checked.causes.length === 0) annotation = written ?? null;
    if (scope.meter.refusal !== null) return null;
    const literals = scope.tables.tupleLiteralReads;
    if (pairedArgument !== null && annotation !== null && literals !== null && scope.shape.isTuple(endpoint.type)) {
      if (!admit(scope, "edges", 2)) return null;
      const operand = candidate.sourceArguments[pairedArgument];
      if (operand !== undefined && literals.has(operand)
        && !retainLiteralArgumentContext(scope, operand, endpoint.type, annotation)) return null;
    }
  } else if (scope.shape.isTuple(endpoint.type)) {
    if (!admit(scope, "edges")) return null;
    const operand = candidate.sourceArguments[root.index];
    const expression = operand === undefined ? undefined : tupleLiteralExpression(scope, operand);
    if (scope.meter.refusal !== null) return null;
    if (operand !== undefined && expression !== undefined) {
      if (!admit(scope, "edges", 2)) return null;
      const value = candidate.argumentValues[root.index];
      if (scope.checked.ast.arguments(application.invocation)[root.index] !== operand || value?.expression !== operand || value.type !== endpoint.type)
        return throwInvariant(invariant("A rejected tuple argument must retain its actual checked source value."));
      literal = retainTupleLiteral(scope, operand, expression, endpoint.type);
      if (literal === null) return null;
    }
  }
  const position = component(scope, invocation, root.kind === "call-argument" ? { kind: "argument-place", index: root.index }
    : { kind: "parameter", signature, index: root.index });
  return rawType(scope, () => withoutTypeCause(endpoint.type), position, annotation, literal) === null ? null : position;
}

function captureRejectedCall(scope: CaptureScope, invocation: RawNodeRef,
  call: Extract<ResolvedSourceCallInfo, { readonly kind: "conditional-candidates" }>): RawCallSelection | null {
  if (call.declarationOrder.kind !== "available" || call.declarationOrder.signatures.length === 0 || call.diagnostics.length === 0)
    throw new TypeError("front: a rejected call requires its declaration order and actual checker causes");
  const diagnostics: CheckerDiagnosticRef[] = [];
  const hasCandidates = call.candidates.length !== 0;
  if (hasCandidates && !admit(scope, "facts")) return null;
  const known = hasCandidates ? new Map<CheckerDiagnostic, CheckerDiagnosticRef>() : null;
  for (let index = 0; index < call.diagnostics.length; index += 1) {
    if (!admit(scope, "edges")) return null;
    const diagnostic = call.diagnostics[index];
    if (diagnostic === undefined || diagnostic.file !== scope.file)
      return throwInvariant(invariant("A rejected call must retain its actual published checker diagnostic run."));
    const captured = scope.diagnosticRoots.get(diagnostic);
    if (captured === undefined || captured.module !== invocation.module)
      return throwInvariant(invariant("A rejected call must retain its actual published checker diagnostic run."));
    diagnostics.push(captured);
    if (known !== null) {
      if (!admit(scope, "facts")) return null;
      known.set(diagnostic, captured);
    }
  }
  const kind = scope.checked.ast.kindName(call.call) === "KindNewExpression" ? "construct" : "call";
  const base = kind === "call" && isBaseInitialization(scope, call.call);
  const signatureKind = base ? "construct" : kind;
  const declared = captureCallOrder(scope, invocation, call.declarationOrder.signatures, signatureKind, null);
  if (declared === null) return null;
  const candidates: RawCallCandidate[] = [];
  for (let ordinal = 0; ordinal < call.candidates.length; ordinal += 1) {
    if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
    const candidate = call.candidates[ordinal];
    if (candidate === undefined) return throwInvariant(invariant("Rejected call candidates must be dense."));
    const application = candidate.application;
    const applied = application.instantiatedSignature;
    const original = scope.tables.signatureIds.get(application.signature);
    if (applied === undefined || application.invocation !== call.call || application.kind !== kind || original === undefined
      || application.signatureShape.composite !== undefined
      || applied !== application.signature && applied.target !== application.signature)
      throw new TypeError("front: rejected call candidate lacks its actual applied signature association");
    const signature = rawSignature(scope, applied, invocation, signatureKind);
    if (signature === null) return null;
    const callee = requiredCallReference(scope, application.callee.expression);
    if (callee === null) return null;
    const receiver = application.receiver === undefined ? null : requiredCallReference(scope, application.receiver.expression);
    if (receiver === null && application.receiver !== undefined) return null;
    const binding = captureSelectedBindings(scope, candidate, invocation, original, "rejected", undefined, null, null);
    if (binding === null) return null;
    const baseClass = base ? baseConstructorOwner(scope, application) : null;
    if (base && baseClass === null) return null;
    const sourceArguments: RawAuthoredArgument[] = [];
    for (let index = 0; index < candidate.sourceArguments.length; index += 1) {
      if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
      const argument = candidate.sourceArguments[index];
      if (argument === undefined) return throwInvariant(invariant("A rejected call requires its actual authored argument."));
      const spread = scope.checked.ast.kindName(argument) === "KindSpreadElement";
      const operand = spread ? scope.checked.ast.as.AsSpreadElement(argument)?.Expression : argument;
      if (operand === undefined) return throwInvariant(invariant("A rejected spread requires its actual authored operand."));
      const occurrence = requiredCallReference(scope, argument);
      if (occurrence === null) return null;
      const expression = spread ? requiredCallReference(scope, operand) : occurrence;
      if (expression === null) return null;
      sourceArguments.push({ occurrence, expression, kind: spread ? "spread" : "value", component: notProvided() });
    }
    const constraints: RawConstraint[] = [];
    if (candidate.constraints.length !== 0 && !admit(scope, "facts")) return null;
    const obligationOf = candidate.constraints.length === 0 ? null : new Map<CheckerDiagnostic, RawConstraint>();
    for (let index = 0; index < candidate.constraints.length; index += 1) {
      if (!admit(scope, "edges") || !admit(scope, "facts", 2)) return null;
      const edge = candidate.constraints[index];
      if (edge?.kind !== "write-fit" || edge.application !== application || edge.diagnostic.candidate !== application.signature)
        throw new TypeError("front: rejected call obligations require their actual candidate write-fit relation");
      if (!admit(scope, "facts")) return null;
      const ownership = edge.diagnostic;
      const root = known?.get(ownership.root);
      const separatelyPublished = scope.diagnosticRoots.get(ownership.diagnostic);
      if (root === undefined || ownership.rootCoverage.root !== ownership.root || obligationOf === null || obligationOf.has(ownership.diagnostic)
        || separatelyPublished !== undefined && separatelyPublished !== root)
        return throwInvariant(invariant("A rejected call obligation must own one actual published cause."));
      const site = requiredCallReference(scope, edge.site);
      if (site === null) return null;
      const source = captureRejectedEndpoint(scope, candidate, invocation, signature, edge.source, null);
      if (source === null) return null;
      const paired = call.candidates.length === 1 && edge.source.root.kind === "call-argument" ? edge.source.root.index : null;
      const destination = captureRejectedEndpoint(scope, candidate, invocation, signature, edge.destination, paired);
      if (destination === null) return null;
      const captured: RawConstraint = { kind: "write-fit", site, diagnostic: root, root, application: invocation, source, destination };
      constraints.push(captured);
      obligationOf.set(ownership.diagnostic, captured);
    }
    const causes: CheckerDiagnosticRef[] = [];
    const coverage: RawDiagnosticCoverage[] = [];
    if (candidate.diagnostics.length !== candidate.diagnosticCoverage.length)
      return throwInvariant(invariant("A rejected call requires its actual diagnostic coverage inventory."));
    for (let index = 0; index < candidate.diagnostics.length; index += 1) {
      if (!admit(scope, "edges", 2) || !admit(scope, "facts")) return null;
      const originalDiagnostic = candidate.diagnostics[index];
      const receipt = candidate.diagnosticCoverage[index];
      const root = originalDiagnostic === undefined ? undefined : known?.get(originalDiagnostic);
      if (root === undefined || receipt === undefined || receipt.root !== originalDiagnostic)
        return throwInvariant(invariant("Rejected call coverage must retain its actual candidate diagnostic."));
      causes.push(root);
      if (receipt.kind === "unavailable") {
        coverage.push({ kind: "unavailable", root });
        continue;
      }
      if (receipt.purpose.kind !== "alternative-applicability" || receipt.purpose.invocation !== call.call)
        throw new TypeError("front: complete rejected call coverage requires its actual alternative applicability receipt");
      const obligations: RawConstraint[] = [];
      for (let index = 0; index < receipt.obligations.length; index += 1) {
        if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
        const obligation = receipt.obligations[index];
        const related = obligation === undefined ? undefined : obligationOf?.get(obligation.diagnostic);
        if (obligation?.application !== application || obligation.kind !== "applicability" || related === undefined || related.root !== root)
          throw new TypeError("front: rejected call coverage has no matching candidate obligation");
        obligations.push(related);
      }
      coverage.push({ kind: "complete", root, obligations, purpose: { kind: "alternative-applicability", invocation } });
    }
    candidates.push({ ordinal, offer: original,
      application: capturedApplication(application.kind, invocation, callee, receiver, signature, baseClass, binding, null),
      sourceArguments, arguments: notProvided(),
      inferenceContributions: binding.contributions, constraints, diagnostics: causes, diagnosticCoverage: coverage });
  }
  if (!admit(scope, "facts")) return null;
  const list = rawCandidateListId(scope.tables.candidates.length);
  scope.tables.candidates.push({ id: list, candidates });
  return { kind: "conditional-candidates", invocation, declarationOrder: available(declared.order), candidates: list, diagnostics };
}

function layoutSyntaxFault(scope: CaptureScope, at: Hir.SyntaxNode<Hir.SyntaxPhase>, detail: string): null {
  const name = hostDiagnosticCode("TSONIC_LAYOUT_DESCRIPTOR_SYNTAX");
  scope.invalidLayout = { code: { kind: "host", name, rendered: name }, source: "front", severity: "error",
    site: { kind: "source", origin: at.origin }, message: detail, evidence: [], arguments: [], related: [], fix: null };
  return null;
}

function unavailableLayoutSelector(scope: CaptureScope, selector: RawLayoutSelector): null {
  const at = scope.syntaxOf(selector.access.node);
  if (at === undefined) return throwInvariant(invariant("An unavailable selector retains its actual authored access."));
  return layoutSyntaxFault(scope, at, "A physical field selector requires an actual checked stored member.");
}

function layoutCaptureAdmission(scope: CaptureScope, work: number, created: number): Diagnostic | null {
  return admit(scope, "edges", work) && admit(scope, "facts", created) ? null :
      scope.meter.refusal ?? throwInvariant(invariant("Layout descriptor admission retains its actual first refusal."));
}

function captureLayoutSyntax(scope: CaptureScope, input: Hir.Expression<Hir.SyntaxPhase>,
  kind: RawLayoutConstruction["construction"], retainField: (operand: Hir.Expression<Hir.SyntaxPhase>) => Diagnostic | null,
): Hir.LayoutDescriptorSyntax<Hir.SyntaxPhase> | null {
  const selected = readLayoutDescriptor<Hir.SyntaxPhase, Diagnostic>(input, kind,
    (work, created) => layoutCaptureAdmission(scope, work, created), retainField);
  if (selected.kind === "resource-stop") return null;
  if (selected.kind === "invalid") {
    const at = scope.syntaxOf(selected.fault.at);
    if (at === undefined) return throwInvariant(invariant("A layout descriptor fault retains its exact authored site."));
    const problem = selected.fault;
    const detail = "name" in problem ? `Layout descriptor property ${problem.name} is ${problem.kind.replace("-property", "")}.`
      : problem.kind === "not-inline" ? "A layout descriptor must be an inline object."
      : problem.kind === "not-inline-fields" ? "Layout fields must be an inline array."
      : problem.kind === "invalid-field-entry" ? "Each layout field must be a non-spread descriptor expression."
      : problem.kind === "invalid-selector" ? "A field selector must be one arrow formal with a direct non-optional property access."
      : "A layout descriptor accepts only ordinary data properties.";
    return layoutSyntaxFault(scope, at, detail);
  }
  return selected.value;
}

function capturedLayoutSelector(scope: CaptureScope, value: Hir.LayoutSelectorSyntax<Hir.SyntaxPhase>): RawLayoutSelector | null {
  if (layoutCaptureAdmission(scope, 4, scope.fieldSelectors === null ? 7 : 6) !== null) return null;
  const { arrow, formal, access, receiver } = value;
  if (arrow.parent === null || formal.parent !== arrow.id || access.parent !== arrow.id || receiver.parent !== access.id)
    return throwInvariant(invariant("A field selector belongs to its exact authored arrow, formal and property occurrence."));
  const at = (node: Hir.SyntaxNode<Hir.SyntaxPhase>): RawNodeRef => {
    if (scope.syntaxOf(node.id) !== node)
      return throwInvariant(invariant("A field selector retains its actual captured syntax pointer."));
    return { module: scope.module, node: node.id };
  };
  const selected = { expression: at(arrow), parent: arrow.parent, formal: at(formal), access: at(access), receiver: at(receiver) };
  const pending = scope.fieldSelectors ??= new Map();
  if (pending.has(access.id)) return throwInvariant(invariant("A physical selector has one actual originating quotation."));
  pending.set(access.id, selected);
  return selected;
}

function capturedLayoutQuery(scope: CaptureScope, application: RawLayoutQuery["application"], declaration: RawNodeRef,
  operation: RawLayoutQuery["operation"], operands: readonly RawAuthoredArgument[]): RawLayoutQuery | null {
  if (operation !== "field-offset") return { application, declaration, operands, operation };
  if (!admit(scope, "edges")) return null;
  const call = scope.syntaxOf(application.invocation.node);
  if (call?.kind !== "CallExpression")
    return throwInvariant(invariant("A field observation must retain its actual authored call."));
  if (operands.length !== 2 || call.arguments.nodes.length !== 2)
    return layoutSyntaxFault(scope, call, "A field observation requires its layout and one inline field selector.");
  if (!admit(scope, "edges")) return null;
  const actual = call.arguments.nodes[1];
  const authored = operands[1];
  if (actual === undefined || authored?.kind !== "value" || authored.expression.module !== scope.module ||
    authored.expression.node !== actual.id || actual.parent !== call.id)
    return throwInvariant(invariant("A field observation must retain its exact second authored operand."));
  const selected = readLayoutSelector<Hir.SyntaxPhase, Diagnostic>(actual, (work, records) => layoutCaptureAdmission(scope, work, records));
  if (selected.kind === "resource-stop") return null;
  if (selected.kind === "invalid") {
    const site = scope.syntaxOf(selected.fault.at);
    if (site === undefined) return throwInvariant(invariant("A field selector fault retains its exact authored site."));
    return layoutSyntaxFault(scope, site, "A field selector must be one arrow formal with a direct non-optional property access.");
  }
  const selector = capturedLayoutSelector(scope, selected.value);
  return selector === null ? null : { application, declaration, operands, operation, selector };
}

function capturedLayoutConstruction(scope: CaptureScope, application: RawLayoutConstruction["application"], declaration: RawNodeRef,
  kind: RawLayoutConstruction["construction"], sourceArguments: readonly RawAuthoredArgument[]): RawLayoutConstruction | null {
  if (!admit(scope, "edges")) return null;
  const invocation = scope.syntaxOf(application.invocation.node);
  if (invocation?.kind !== "CallExpression")
    return throwInvariant(invariant("A selected layout constructor must retain its actual authored call syntax."));
  if (sourceArguments.length !== 1 || invocation.arguments.nodes.length !== 1)
    return layoutSyntaxFault(scope, invocation, "A layout constructor requires exactly one inline descriptor.");
  const authored = sourceArguments[0];
  const input = invocation.arguments.nodes[0];
  if (authored?.kind !== "value" || input === undefined)
    return layoutSyntaxFault(scope, invocation, "A layout constructor requires its actual non-spread inline descriptor.");
  if (authored.expression.module !== scope.module || authored.expression.node !== input.id || input.parent !== invocation.id)
    return throwInvariant(invariant("A layout descriptor must be the actually selected authored argument."));
  const occurrence = (node: Hir.SyntaxNode<Hir.SyntaxPhase>): RawLayoutOperand => {
    if (node.parent === null || scope.syntaxOf(node.id) !== node)
      return throwInvariant(invariant("A layout operand belongs to its actual admitted source occurrence."));
    return { expression: { module: scope.module, node: node.id }, parent: node.parent };
  };
  if (kind === "value" && layoutCaptureAdmission(scope, 0, 1) !== null) return null;
  const fields: RawLayoutOperand[] | null = kind === "value" ? [] : null;
  const value = captureLayoutSyntax(scope, input, kind, operand => {
    if (fields === null) return throwInvariant(invariant("Only a value layout has authored field operands."));
    const stopped = layoutCaptureAdmission(scope, 1, 3);
    if (stopped !== null) return stopped;
    fields.push(occurrence(operand));
    return null;
  });
  if (value === null) return null;
  const count = value.kind === "array" ? 6 : 4;
  if (layoutCaptureAdmission(scope, count + 1, 2 * count + (value.kind === "value" ? 4 : value.kind === "array" ? 3 : 2)) !== null) return null;
  const descriptor = { module: scope.module, node: input.id };
  if (value.kind === "field") {
    const selector = capturedLayoutSelector(scope, value.select);
    return selector === null ? null : { kind: "layout-construction", construction: "field", application, declaration, descriptor,
      selector, byteOffset: occurrence(value.byteoffset), byteAlignment: occurrence(value.bytealignment), fieldLayout: occurrence(value.fieldlayout) };
  }
  const geometry = { dataLayout: occurrence(value.datalayout), byteSize: occurrence(value.bytesize),
    byteAlignment: occurrence(value.bytealignment), stride: occurrence(value.stride) };
  if (value.kind === "array") return { kind: "layout-construction", construction: "array", application, declaration, descriptor,
    geometry, element: occurrence(value.elementlayout), length: occurrence(value.length) };
  if (fields === null) return throwInvariant(invariant("A selected value layout must retain its own authored field vector."));
  return { kind: "layout-construction", construction: "value", application, declaration, descriptor, geometry, fields,
    fieldList: { module: scope.module, node: value.fields.id } };
}

function acquireCallEvidence(scope: CaptureScope, node: Node): ResolvedSourceCallInfo | null {
  const captured = scope.checker.acquireResolvedCall(node, nativeCaptureAdmission(scope));
  if (captured.kind === "refused") {
    if (captured.stop !== scope.meter.refusal)
      return throwInvariant(invariant("A call acquisition must retain its actual first capture refusal."));
    return null;
  }
  if (captured.kind === "unavailable") return throwInvariant(invariant("The checker gave no completed evidence for a captured call."));
  const info = captured.value;
  if (info.call !== node) return throwInvariant(invariant("Call evidence must retain its actual source invocation."));
  return info;
}

function lexicalCalleeOf(scope: CaptureScope, application: SelectedCall["application"]): RawLexicalCallee | null {
  const ast = scope.checked.ast;
  const declaration = application.signatureShape.declaration;
  if (ast.kindName(declaration) !== "KindFunctionType") return null;
  if (!admit(scope, "edges", 3)) return null;
  const { callee } = application;
  const formal = callee.selectedDeclaration;
  if (declaration === undefined || formal === undefined || ast.kindName(formal) !== "KindParameter" ||
    ast.kindName(callee.expression) !== "KindIdentifier" || application.receiver !== undefined ||
    application.signature !== application.instantiatedSignature || application.signature.mapper !== undefined ||
    ast.parent(declaration) !== formal || callee.authoredTypeNode !== declaration || ast.typeNode(formal) !== declaration)
    return null;
  if (!admit(scope, "facts")) return null;
  const original = requiredCallReference(scope, declaration);
  if (original === null) return null;
  const selected = requiredCallReference(scope, formal);
  return selected === null ? null : { declaration: original, formal: selected };
}

function moduleCalleeOf(scope: CaptureScope, application: SelectedCall["application"]): RawNodeRef | null {
  const { ast } = scope.checked;
  const declaration = application.callee.selectedDeclaration;
  if (application.kind !== "call" || application.receiver !== undefined || declaration === undefined
    || ast.kindName(declaration) !== "KindVariableDeclaration") return null;
  if (!admit(scope, "edges")) return null;
  const list = ast.parent(declaration);
  if (list === undefined || ast.kindName(list) !== "KindVariableDeclarationList" || !admit(scope, "edges")) return null;
  const statement = ast.parent(list);
  if (statement === undefined || ast.kindName(statement) !== "KindVariableStatement" || !admit(scope, "edges")) return null;
  const root = ast.parent(statement);
  if (root === undefined || ast.kindName(root) !== "KindSourceFile" || !admit(scope, "edges")) return null;
  const file = ast.getSourceFile(root);
  if (file === undefined || ast.isDeclarationFile(file)) return null;
  const module = moduleOfFile(scope.program, file, ast);
  if (module === undefined || OpenedProgram.file(scope.program, module)?.origin.kind !== "snapshot") return null;
  if (!admit(scope, "facts")) return null;
  return requiredCallReference(scope, declaration);
}

function selectedFormalLiteralAnnotation(scope: CaptureScope, selected: SelectedCall, index: number, type: Type, argument: Node): Node | null {
  const tuple = scope.shape.isTuple(type);
  if (!tuple && (!scope.shape.isUnion(type) || scope.checked.ast.kindName(argument) !== "KindArrayLiteralExpression")) return null;
  if (!admit(scope, "edges")) return null;
  const application = selected.application;
  const formal = selected.parameters[index];
  const original = application.signatureShape.parameters[index];
  const declaration = formal?.parameterDeclaration;
  const annotation = formal?.authoredTypeNode;
  const ast = scope.checked.ast;
  if (formal?.parameterIndex !== index || formal.rest || formal.acceptsOmission || formal.selectedType !== type
    || formal.parameterSymbol !== application.instantiatedSignature.parameters[index] || original?.index !== index
    || original.rest || original.optional || declaration === undefined || original.declaration !== declaration
    || ast.kindName(declaration) !== "KindParameter" || ast.parent(declaration) !== application.signatureShape.declaration
    || annotation === undefined || ast.typeNode(declaration) !== annotation) return null;
  if (tuple) return resolveTupleLayout(scope, type, annotation)?.source ?? null;
  const written = sourceType(scope, { kind: "annotation", node: annotation });
  return written?.type === type && written.causes.length === 0 ? annotation : null;
}

function captureCall(scope: CaptureScope, node: Node, invocation: RawNodeRef, contextual: ResolvedSourceTypeInfo | undefined,
  contextualTuple: Node | null, prepared: ResolvedSourceCallInfo | null,
  sharedResult: RawTypeId | null): RawCallSelection | "argument-placement" | null {
  if (!admit(scope, "facts") || scope.tables.callReads !== null && !admit(scope, "edges")) return null;
  if (!scope.emptyObservationInventory && scope.checked.ast.kindName(node) === "KindCallExpression") {
    const passing = scope.checked.sourceFacts.getFact(node, argumentPassingFactKey);
    if (passing?.role === "argument" && passing.storageExpression !== node) {
      if (!admit(scope, "edges")) return null;
      const arguments_ = scope.checked.ast.arguments(node);
      const source = scope.checked.ast.as.AsCallExpression(node)?.Expression;
      const marker = scope.checked.sourceFacts.getFact(source, sourceMarkerFactKey);
      const mode = marker?.kind !== "call-marker" ? null
        : marker.marker === "write-only-reference" ? "byref-writeonly-must-init"
        : marker.marker === "read-write-reference" ? "byref-readwrite"
        : marker.marker === "read-only-reference" ? "byref-readonly" : null;
      if (mode === null || mode !== passing.mode || arguments_.length !== 1 || arguments_[0] !== passing.storageExpression
        || scope.checked.ast.parent(passing.storageExpression) !== node)
        return throwInvariant(invariant("An argument placement must retain its actual selected marker and source operand."));
      const storageExpression = requiredCallReference(scope, passing.storageExpression);
      if (storageExpression === null || !admit(scope, "facts")) return null;
      scope.callCore.set(invocation.node, { role: "argument-placement", passing: { role: "argument", mode, storageExpression } });
      return "argument-placement";
    }
  }
  const tuple = scope.tables.callReads?.get(node);
  const info = prepared ?? tuple?.call ?? acquireCallEvidence(scope, node);
  if (info === null) return null;
  if (!scope.emptyCoreInventory && info.kind === "conditional-candidates" && !info.optionalChain &&
      info.candidates.length === 1 && info.diagnostics.length !== 0) {
    if (!admit(scope, "edges")) return null;
    const candidate = info.candidates[0];
    if (candidate === undefined) return throwInvariant(invariant("A single checked candidate must be present."));
    const callee = candidate.application.callee.expression;
    const role = layoutRole(scope.checked.sourceFacts.getFact(callee, sourceMarkerFactKey));
    if (role?.kind === "construction" && candidate.application.invocation === node &&
        scope.checked.ast.as.AsCallExpression(node)?.Expression === callee) {
      const authored = scope.syntaxOf(invocation.node);
      if (authored?.kind !== "CallExpression") return throwInvariant(invariant("A rejected quoted call retains its original written syntax."));
      if (candidate.sourceArguments.length !== 1 || authored.arguments.nodes.length !== 1)
        return layoutSyntaxFault(scope, authored, "A layout constructor requires exactly one inline descriptor.");
      const native = candidate.sourceArguments[0];
      const input = authored.arguments.nodes[0];
      if (native === undefined || input === undefined || scope.ownNodes.get(native) !== input.id)
        return throwInvariant(invariant("A rejected quoted argument must retain its exact authored occurrence."));
      if (captureLayoutSyntax(scope, input, role.construction, () => null) === null) return null;
    }
  }
  if (info.kind === "conditional-candidates" && !info.optionalChain)
    return captureRejectedCall(scope, invocation, info);
  if (info.kind !== "applicable") throw new TypeError("front: conditional or untyped call capture is not implemented");
  const selected = info.selection;
  const application = selected.application;
  const read = tuple?.read ?? null;
  const method = read !== null && !("Kind" in read) && read.kind === "selected-method-result" ? read : null;
  const tupleRead = read !== null && ("Kind" in read || read.kind !== "selected-method-result") ? read : null;
  const tupleProjection = tupleRead !== null && !("Kind" in tupleRead) ? tupleRead : null;
  if (application.invocation !== node || application.kind !== (scope.checked.ast.kindName(node) === "KindNewExpression" ? "construct" : "call"))
    return throwInvariant(invariant("A selected call must retain its actual invocation."));
  const base = application.kind === "call" && isBaseInitialization(scope, node);
  const signatureKind = base ? "construct" : application.kind;
  const classOwnerOfBase = base ? baseConstructorOwner(scope, application) : null;
  if (base && classOwnerOfBase === null) return null;
  if (info.declarationOrder.kind !== "available" || info.declarationOrder.signatures.length === 0)
    return throwInvariant(invariant("An applicable call requires its actual checked declaration order."));
  if (application.instantiatedSignature !== application.signature && application.instantiatedSignature.target !== application.signature)
    return throwInvariant(invariant("An applicable call must retain its actual declared and instantiated signature association."));
  if (application.signatureShape.composite !== undefined)
    throw new TypeError("front: composed call capture is not implemented");
  if (selected.constraints.length !== 0 || selected.diagnostics.length !== 0 || selected.diagnosticCoverage.length !== 0)
    throw new TypeError("front: call diagnostic obligations capture is not implemented");
  if (method !== null && (method.selection !== selected || sharedResult === null))
    return throwInvariant(invariant("A prepared call result must retain its own selection and expression read."));
  const construction = tuple?.construction ?? null;
  if (construction !== null && (application.kind !== "construct" || sharedResult === null))
    return throwInvariant(invariant("A prepared construction must retain its own selection and expression read."));
  const signature = rawSignature(scope, application.instantiatedSignature, invocation, signatureKind, null, method ?? tupleProjection, construction);
  if (signature === null) return null;
  const callee = referenceTo(scope, scope.program, application.callee.expression);
  if (callee === null) return scope.meter.refusal !== null ? null : throwInvariant(invariant("The selected callee has no source identity."));
  const receiver = application.receiver === undefined ? null : requiredCallReference(scope, application.receiver.expression);
  if (receiver === null && application.receiver !== undefined) return null;
  const sourceArguments: RawAuthoredArgument[] = [];
  let tupleSources: Map<number, { readonly type: Type; readonly read: TupleValueRead }> | null = null;
  for (let index = 0; index < selected.sourceArguments.length; index += 1) {
    if (!admit(scope, "edges")) return null;
    const argument = selected.sourceArguments[index];
    if (argument === undefined) return throwInvariant(invariant("A selected call requires its actual dense authored arguments."));
    const ast = scope.checked.ast;
    const spread = ast.kindName(argument) === "KindSpreadElement";
    const operand = spread ? ast.as.AsSpreadElement(argument)?.Expression : argument;
    if (operand === undefined) return throwInvariant(invariant("A selected spread requires its actual authored operand."));
    const occurrence = referenceTo(scope, scope.program, argument);
    if (occurrence === null) return scope.meter.refusal !== null ? null : throwInvariant(invariant("A call argument has no source identity."));
    const expression = spread ? referenceTo(scope, scope.program, operand) : occurrence;
    if (expression === null) return scope.meter.refusal !== null ? null : throwInvariant(invariant("A spread operand has no source identity."));
    const position = spread ? component(scope, expression, null) : component(scope, invocation, { kind: "argument-place", index });
    if (position === null || !admit(scope, "facts")) return null;
    const answer = sourceType(scope, { kind: "expression", node: operand });
    if (scope.meter.refusal !== null) return null;
    const tupleOperand = answer !== undefined && answer.causes.length === 0 && scope.shape.isTuple(answer.type)
      ? unparenthesizedTupleValue(scope, operand) : undefined;
    const tupleLiteral = tupleOperand !== undefined && ast.kindName(tupleOperand) === "KindArrayLiteralExpression" ? tupleOperand : undefined;
    const literal = tupleLiteral === undefined || answer === undefined ? null : retainTupleLiteral(scope, operand, tupleLiteral, answer.type);
    if (scope.meter.refusal !== null) return null;
    const owned = literal === null && (spread || answer !== undefined && scope.shape.isTuple(answer.type))
      ? valueTupleRead(scope, tupleOperand ?? operand, answer) : null;
    if (scope.meter.refusal !== null) return null;
    if (!spread && owned !== null && answer !== undefined) {
      if (!admit(scope, "facts", tupleSources === null ? 3 : 2)) return null;
      (tupleSources ??= new Map()).set(index, { type: answer.type, read: owned });
    }
    const annotation = owned !== null && "Kind" in owned ? owned : null;
    const result = owned !== null && !("Kind" in owned) ? owned : null;
    enqueueRawType(scope, answer, position, annotation, literal ?? result, ast.kindName(operand) === "KindNumericLiteral" ? operand : null);
    sourceArguments.push({ occurrence, expression, kind: spread ? "spread" : "value", component: available(position) });
  }
  const bindings: RawArgumentBinding[] = [];
  let currentSource = -1;
  for (let index = 0; index < selected.arguments.values.length; index += 1) {
    if (!admit(scope, "edges")) return null;
    const argument = selected.arguments.values[index];
    if (argument === undefined) return throwInvariant(invariant("A selected call requires its actual dense effective arguments."));
    const authored = sourceArguments[argument.sourceArgumentIndex];
    const expansion = argument.spreadElementIndex;
    if (authored === undefined || selected.sourceArguments[argument.sourceArgumentIndex] !== argument.sourceArgument
      || argument.effectiveArgumentIndex !== bindings.length
      || (argument.sourceForm === "spread-element"
        ? authored.kind !== "spread" || expansion === undefined || !Number.isSafeInteger(expansion) || expansion < 0
          || Object.is(expansion, -0) || scope.checked.ast.kindName(argument.effectiveArgument) !== "KindSyntheticExpression"
        : expansion !== undefined || argument.effectiveArgument !== argument.sourceArgument
          || authored.kind !== (argument.sourceForm === "value" ? "value" : "spread")
          || (argument.sourceForm === "spread-sequence") !== (argument.parameterForm === "rest-sequence")))
      return throwInvariant(invariant("A selected transport must retain its actual authored argument and effective slot."));
    const source = component(scope, invocation, { kind: "argument-place", index: argument.effectiveArgumentIndex });
    if (source === null) return null;
    const destination = component(scope, invocation, { kind: "parameter", signature, index: argument.parameterIndex });
    if (destination === null) return null;
    if (argument.selectedArgumentType === undefined || argument.selectedParameterType === undefined)
      throw new TypeError("front: incomplete selected call argument types capture is not implemented");
    const tupleElement = expansion !== undefined && scope.shape.isTuple(argument.selectedArgumentType);
    if (argument.sourceArgumentIndex < currentSource)
      return throwInvariant(invariant("Effective call arguments must retain their actual authored source order."));
    currentSource = argument.sourceArgumentIndex;
    const literalNode = selected.sourceArguments[argument.sourceArgumentIndex] === argument.sourceArgument
      && argument.effectiveArgument === argument.sourceArgument && scope.checked.ast.kindName(argument.sourceArgument) === "KindNumericLiteral"
      ? argument.sourceArgument : null;
    const tupleSource = argument.sourceForm === "value" ? tupleSources?.get(argument.sourceArgumentIndex) : undefined;
    const sourceRead = tupleSource?.type === argument.selectedArgumentType ? tupleSource.read : null;
    const sourceAnnotation = sourceRead !== null && "Kind" in sourceRead ? sourceRead : null;
    const sourceResult = sourceRead !== null && !("Kind" in sourceRead) ? sourceRead : null;
    const sourceLiteral = argument.sourceForm === "value" && scope.shape.isTuple(argument.selectedArgumentType)
      ? tupleLiteralRead(scope, argument.sourceArgument, argument.selectedArgumentType) : null;
    if (scope.meter.refusal !== null) return null;
    let spreadProjection: ProjectedOperandUse | null = null;
    if (tupleElement) {
      if (!admit(scope, "facts")) return null;
      spreadProjection = { kind: "projected-operand", role: "spread-tuple-element", type: argument.selectedArgumentType,
        invocation, ordinal: argument.effectiveArgumentIndex };
      if (!admit(scope, "edges")) return null;
      const views = scope.tables.tupleSpreadViews;
      const tuples = views?.get(argument.sourceArgument);
      if (tuples === undefined) {
        if (!admit(scope, "facts", views === null ? 4 : 3)) return null;
        (scope.tables.tupleSpreadViews ??= new Map()).set(argument.sourceArgument, new Set([argument.selectedArgumentType]));
      } else if (!tuples.has(argument.selectedArgumentType)) {
        if (!admit(scope, "facts")) return null;
        tuples.add(argument.selectedArgumentType);
      }
    }
    const destinationAnnotation = argument.parameterForm === "parameter"
      ? selectedFormalLiteralAnnotation(scope, selected, argument.parameterIndex, argument.selectedParameterType, argument.sourceArgument) : null;
    const constructorAnnotation = argument.parameterForm === "parameter"
      ? construction?.formals?.get(argument.parameterIndex) : undefined;
    if (destinationAnnotation !== null && argument.sourceForm === "value"
      && !retainLiteralArgumentContext(scope, argument.sourceArgument, argument.selectedParameterType, destinationAnnotation)) return null;
    if (rawType(scope, () => withoutTypeCause(argument.selectedArgumentType), source, sourceAnnotation,
      sourceLiteral ?? sourceResult ?? spreadProjection, literalNode) === null
      || rawType(scope, () => withoutTypeCause(argument.selectedParameterType), destination,
        destinationAnnotation ?? constructorAnnotation ?? null) === null) return null;
    bindings.push({ sourceArgument: authored.occurrence, sourceArgumentIndex: argument.sourceArgumentIndex,
      effectiveArgumentIndex: argument.effectiveArgumentIndex, sourceForm: argument.sourceForm, spreadElementIndex: argument.spreadElementIndex ?? null,
      parameterIndex: argument.parameterIndex, parameterForm: argument.parameterForm, source: available(source), destination: available(destination) });
  }
  const declared = captureCallOrder(scope, invocation, info.declarationOrder.signatures, signatureKind, application.signature,
    method);
  if (declared === null) return null;
  const declarationOrdinal = declared.position;
  const original = declarationOrdinal === null ? undefined : declared.order[declarationOrdinal];
  if (declarationOrdinal === null || original === undefined)
    return throwInvariant(invariant("An applicable call must retain its actual selected position in declaration order."));
  const capturedBindings = captureSelectedBindings(scope, selected, invocation, original, "applicable", contextual, contextualTuple, tupleProjection);
  if (capturedBindings === null) return null;
  const result = sharedResult ?? rawType(scope, () => withoutTypeCause(info.resultType), component(scope, invocation, null),
    tupleRead !== null && "Kind" in tupleRead ? tupleRead : null, tupleProjection);
  if (result === null) return null;
  const candidates = rawCandidateListId(scope.tables.candidates.length);
  if (!admit(scope, "facts") || !admit(scope, "facts")) return null;
  const interfaceBindings: Extract<RawCallReceiverBindings, { readonly kind: "interface" | "unavailable-interface" }> | null =
    selected.interfaceApplication.kind === "selected-interface"
    ? captureInterfaceCallBindings(scope, selected, invocation, original)
    : selected.interfaceApplication.kind === "unavailable" ? { kind: "unavailable-interface" } : null;
  if (selected.interfaceApplication.kind === "selected-interface" && interfaceBindings === null) return null;
  const rawApplication = capturedApplication(application.kind, invocation, callee, receiver, signature, classOwnerOfBase,
    capturedBindings, interfaceBindings);
  scope.tables.candidates.push({ id: candidates, candidates: [{ ordinal: 0, offer: original,
    application: rawApplication, sourceArguments,
    arguments: available(bindings), inferenceContributions: capturedBindings.contributions,
    constraints: [], diagnostics: [], diagnosticCoverage: [] }] });
  captureFacts(scope);
  if (scope.meter.refusal !== null) return null;
  const completed = scope.tables.signatures[signature];
  if (completed === undefined) return throwInvariant(invariant("A selected call has no completed captured signature."));
  if (rawApplication.kind === "base-initialization") {
    if (!scope.emptyObservationInventory) {
      if (!admit(scope, "facts")) return null;
      scope.callCore.set(invocation.node, "base-initialization");
    }
  } else if (!scope.emptyCoreInventory) {
    const layout = layoutRole(scope.checked.sourceFacts.getFact(node, sourceMarkerFactKey));
    const marker = scope.checked.sourceFacts.getFact(application.callee.expression, sourceMarkerFactKey);
    const pointer = typedPointerRole(marker);
    if (layout !== null) {
      if (!admit(scope, "edges")) return null;
      const declaration = scope.tables.signatures[original]?.declaration;
      const callable = declaration === undefined || declaration === null ? undefined : admittedTypeUse(scope, declaration);
      if (rawApplication.kind !== "call" || declaration === undefined || declaration === null
        || scope.checked.ast.as.AsCallExpression(node)?.Expression !== application.callee.expression
        || callable === undefined || callable !== application.signatureShape.declaration)
        return throwInvariant(invariant("A layout operation must retain the actual applicable selected call declaration."));
      const provider = providerDeclaration(scope, callable, declaration);
      if (provider === null) return null;
      if (provider !== undefined && provider.identity.signatureId === null)
        return throwInvariant(invariant("A provider layout operation must retain its actual selected signature receipt."));
      if (!admit(scope, "facts", layout.kind === "construction" ? 3 : 2)) return null;
      if (layout.kind === "construction") {
        const capture = capturedLayoutConstruction(scope, rawApplication, declaration, layout.construction, sourceArguments);
        if (capture === null) return null;
        scope.tables.memoryDescriptors.push(capture);
        scope.callCore.set(invocation.node, { role: "layout-construction", capture, provider });
      } else {
        const capture = capturedLayoutQuery(scope, rawApplication, declaration, layout.operation, sourceArguments);
        if (capture === null) return null;
        scope.callCore.set(invocation.node, { role: "layout-query", capture, provider });
      }
    } else if (pointer !== null) {
      if (!admit(scope, "edges")) return null;
      const fact = scope.checked.sourceFacts.getFact(node, pointerOperationFactKey);
      if (fact === undefined) return throwInvariant(invariant("A selected pointer operation requires its actual installed call fact."));
      if (fact.call !== node || fact.operation !== pointer || fact.selection.kind !== "observed"
        || fact.selection.value.kind !== "applicable" || fact.selection.value.call !== node
        || fact.selection.value.selection.application.instantiatedSignature !== application.instantiatedSignature
        || fact.selection.value.selection.application.signature !== application.signature
        || fact.selection.value.selection.application.signatureShape.declaration !== application.signatureShape.declaration)
        return throwInvariant(invariant("A selected pointer operation must borrow the actual resolved call and declaration."));
      const declaration = scope.tables.signatures[original]?.declaration;
      const callable = declaration == null ? undefined : admittedTypeUse(scope, declaration);
      if (rawApplication.kind !== "call" || declaration == null || callable === undefined || callable !== application.signatureShape.declaration)
        return throwInvariant(invariant("A pointer operation must name its actual selected declaration."));
      if (!admit(scope, "facts", 3)) return null;
      const args: RawNodeRef[] = [];
      const types: RawNodeRef[] = [];
      if (fact.arguments.length !== sourceArguments.length)
        return throwInvariant(invariant("A pointer operation must retain every actual authored argument."));
      for (let position = 0; position < sourceArguments.length; position += 1) {
        if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
        const authored = sourceArguments[position];
        const actual = fact.arguments[position];
        if (authored === undefined || actual === undefined || admittedTypeUse(scope, authored.occurrence) !== actual)
          return throwInvariant(invariant("The selected pointer operand must be the actual authored argument."));
        args.push(authored.occurrence);
        if (pointer === "address-of" && position === 0) {
          const storage = capturedStorage(scope, actual, authored.occurrence, null);
          if (storage === null) return null;
          scope.storage.push(storage);
        }
      }
      const authoredTypes = scope.checked.ast.typeArguments(node);
      if (authoredTypes.length !== fact.typeArguments.length)
        return throwInvariant(invariant("A pointer operation must retain its actual authored type arguments."));
      for (let position = 0; position < authoredTypes.length; position += 1) {
        if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
        const actual = fact.typeArguments[position];
        if (actual === undefined || actual !== authoredTypes[position])
          return throwInvariant(invariant("A pointer type operand must be its actual authored occurrence."));
        const reference = requiredCallReference(scope, actual);
        if (reference === null) return null;
        types.push(reference);
      }
      scope.callCore.set(invocation.node, { role: "pointer-operation",
        capture: { family: "typed-location", selection: "applicable", operation: fact.operation, exportName: fact.exportName,
          declaration, arguments: args, typeArguments: types, pointee: fact.pointee.kind === "available" ? "available" : fact.pointee.reason } });
    } else if (marker?.kind === "call-marker" && (marker.marker === "struct" || marker.marker === "field" || marker.marker === "default-value")) {
      if (!admit(scope, "edges")) return null;
      const declaration = scope.tables.signatures[original]?.declaration;
      if (declaration !== undefined && declaration !== null && scope.checked.ast.as.AsCallExpression(node)?.Expression === application.callee.expression) {
        const callable = admittedTypeUse(scope, declaration);
        if (callable !== undefined && callable === application.signatureShape.declaration) {
          const provider = marker.marker === "default-value" ? providerDeclaration(scope, callable, declaration) : undefined;
          if (provider === null) return null;
          if (provider !== undefined && provider.identity.signatureId === null)
            return throwInvariant(invariant("A target default provider must retain its selected signature receipt."));
          if (marker.marker === "default-value" && provider === undefined && !admit(scope, "edges")) return null;
          const sourceDefault = marker.marker === "default-value" && (provider !== undefined || snapshotDeclaration(scope.program, declaration));
          if (!admit(scope, "facts", sourceDefault ? 2 : 1)) return null;
          const selectedMarker = { role: marker.marker, declaration } satisfies MarkerApplication;
          scope.callCore.set(invocation.node, sourceDefault
            ? { role: "target-default", application: selectedMarker, provider: provider ?? null } : selectedMarker);
        }
      }
    } else if (marker === undefined && rawApplication.kind === "construct" && scope.closedApplicationRoles && rawApplication.classOwner !== null) {
      if (!admit(scope, "edges")) return null;
      if (snapshotDeclaration(scope.program, rawApplication.classOwner)) {
        if (!admit(scope, "facts")) return null;
        scope.callCore.set(invocation.node, "ordinary");
      }
    } else if (marker === undefined && rawApplication.kind === "call") {
      if (!admit(scope, "edges")) return null;
      const declaration = scope.tables.signatures[original]?.declaration;
      if (declaration !== undefined && declaration !== null) {
        const source = OpenedProgram.file(scope.program, declaration.module)?.origin;
        const native = source?.kind === "session-document" && source.document.artifact === "canonical-export-owner";
        const ordinary = scope.closedApplicationRoles && source?.kind === "snapshot";
        if (native || ordinary) {
          if (!admit(scope, "edges")) return null;
          const callable = admittedTypeUse(scope, declaration);
          if (callable !== undefined && callable === application.signatureShape.declaration) {
            if (native) {
              const receipt = providerDeclaration(scope, callable, declaration);
              if (receipt === null) return null;
              if (receipt !== undefined && receipt.identity.signatureId !== null) {
                if (!admit(scope, "facts")) return null;
                const safety = capturedUnsafeContext(scope, node, invocation, receipt, sourceArguments, info.resultType);
                if (safety === null) return null;
                scope.callCore.set(invocation.node, { role: "provider", receipt, safety });
              }
            } else {
              let ordinaryCallable = scope.checked.ast.body(callable) !== undefined;
              if (!ordinaryCallable) {
                if (!admit(scope, "edges")) return null;
                const kind = scope.checked.ast.kindName(callable);
                ordinaryCallable = kind === "KindFunctionType" || (application.receiver === undefined
                  ? kind === "KindCallSignature" : rawApplication.receiverBindings.kind === "interface" && kind === "KindMethodSignature");
              }
              if (ordinaryCallable) {
                if (!admit(scope, "facts")) return null;
                scope.callCore.set(invocation.node, "ordinary");
              } else if (declaration.module === scope.module && application.receiver === undefined
                && scope.checked.ast.kindName(callable) === "KindFunctionDeclaration" && !scope.emptyApplicationProviders) {
                if (!admit(scope, "edges", 2)) return null;
                const name = scope.checked.ast.name(callable);
                const symbol = name === undefined ? undefined : scope.checker.getSymbolAtLocation(name);
                if (symbol !== undefined) {
                  if (!admit(scope, "facts", 2)) return null;
                  scope.callCore.set(invocation.node, { role: "overload", symbol, declaration: declaration.node });
                }
              }
            }
          }
        }
      }
    }
  }
  const lexicalCallee = lexicalCalleeOf(scope, application);
  if (scope.meter.refusal !== null) return null;
  const moduleCallee = moduleCalleeOf(scope, application);
  if (scope.meter.refusal !== null) return null;
  const stringSearch = nativeStringSearchOf(scope, info, scope.tables.signatures[original]?.declaration);
  if (scope.meter.refusal !== null) return null;
  return { kind: "applicable", invocation, declarationOrder: available(declared.order),
    candidates, declarationOrdinal, result, parameters: completed.parameters, stringSearch, lexicalCallee, moduleCallee };
}

interface OverloadBody {
  readonly container: Node;
  readonly body: RawCallableAssociation["body"];
  readonly parameters: RawCallableAssociation["bodyParameters"];
  readonly family: RawModule["callableFamilies"][number];
}

function objectMemberContract(scope: CaptureScope, element: Node, object: Node, kind: "method" | "property" | "shorthand"): RawFact<readonly RawMemberOrigin[]> | null {
  const read = scope.checker.acquireResolvedObjectLiteralElement(element, nativeCaptureAdmission(scope));
  if (read.kind === "refused") {
    if (read.stop !== scope.meter.refusal) return throwInvariant(invariant("Object member acquisition must retain its first refusal."));
    return null;
  }
  if (!admit(scope, "facts")) return null;
  if (read.kind === "unavailable") return notProvided();
  const selected = read.value;
  if (selected.element !== element || selected.objectLiteral !== object || selected.elementKind !== kind)
    return throwInvariant(invariant("An object member must retain the contract of its own checked occurrence."));
  if (!admit(scope, "facts")) return null;
  const declarations: RawMemberOrigin[] = [];
  if (selected.sourceSelectedSymbol !== selected.sourceElementSymbol) {
    const slots = selected.sourceSelectedDeclarations;
    for (let index = 0; index < slots.length; ++index) {
      if (!admit(scope, "edges")) return null;
      const slot = slots[index];
      if (slot === undefined) return throwInvariant(invariant("A selected object member must retain each declaration."));
      const source = referenceTo(scope, scope.program, slot);
      if (scope.meter.refusal !== null) return null;
      if (source === null) return { kind: "unavailable", reason: "missing-original-component", causes: [] };
      if (!admit(scope, "facts", 2)) return null;
      declarations.push(capturedMemberOrigin(scope.checked.ast.kindName(slot), source, "read"));
    }
  }
  return available(declarations);
}

function captureObjectMembers(scope: CaptureScope, object: Node, reference: RawNodeRef, parent: NodeId | null | undefined):
  readonly RawObjectMemberSlot[] | undefined | null {
  if (!admit(scope, "edges")) return null;
  const call = parent === null || parent === undefined ? undefined : scope.callCore.get(parent);
  if (typeof call === "object" && call.role === "layout-construction" && call.capture.descriptor.node === reference.node)
    return undefined;
  if (!admit(scope, "facts") || !admit(scope, "edges")) return null;
  const literal = scope.syntaxOf(reference.node);
  if (literal?.kind !== "ObjectLiteralExpression")
    return throwInvariant(invariant("An object member contract requires its actual literal."));
  const slots: RawObjectMemberSlot[] = [];
  for (let index = 0; index < literal.properties.nodes.length; ++index) {
    if (!admit(scope, "edges", 2)) return null;
    const member = literal.properties.nodes[index];
    if (member === undefined) return throwInvariant(invariant("An object member occurrence cannot be absent."));
    const element = scope.sourceNodes[member.id];
    if (element === undefined) return throwInvariant(invariant("An object member requires its own checker element."));
    const role = member.kind === "PropertyAssignment" ? "property" : member.kind === "ShorthandPropertyAssignment" ? "shorthand"
      : member.kind === "MethodDeclaration" ? "method" : null;
    const declarations = role === null ? notProvided<readonly RawMemberOrigin[]>() : objectMemberContract(scope, element, object, role);
    if (declarations === null || !admit(scope, "facts")) return null;
    slots.push({ element: member.id, declarations });
  }
  return slots;
}

function captureOverloadBody(scope: CaptureScope, symbol: CheckerSymbol): OverloadBody | null {
  if (!admit(scope, "edges")) return null;
  const { ast } = scope.checked;
  const declarations = scope.checker.getSymbolDeclarations(symbol);
  let implementation: { readonly declaration: Node; readonly node: NodeId; readonly container: Node } | null = null;
  let headers: RawNodeRef[] | null = null;
  let headerContainer: Node | null = null;
  for (let index = 0; index < declarations.length; index += 1) {
    if (!admit(scope, "edges")) return null;
    const declaration = declarations[index];
    if (declaration === undefined || ast.kindName(declaration) !== "KindFunctionDeclaration") continue;
    const body = ast.body(declaration);
    if (body === undefined) {
      const node = scope.ownNodes.get(declaration);
      const container = ast.parent(declaration);
      if (node === undefined || container === undefined || (headerContainer !== null && headerContainer !== container)) return null;
      if (!admit(scope, "facts", headers === null ? 2 : 1)) return null;
      headerContainer = container;
      (headers ??= []).push({ module: scope.module, node });
      continue;
    }
    const node = scope.ownNodes.get(body);
    const container = ast.parent(declaration);
    if (implementation !== null || node === undefined || container === undefined) return null;
    implementation = { declaration, node, container };
  }
  if (implementation === null || headers === null || implementation.container !== headerContainer || !admit(scope, "facts", 3)) return null;
  const owner = scope.ownNodes.get(implementation.declaration);
  if (owner === undefined) return null;
  const source = ast.parameters(implementation.declaration);
  const parameters: RawNodeRef[] = [];
  for (let index = 0; index < source.length; index += 1) {
    if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
    const parameter = source[index];
    const node = parameter === undefined ? undefined : scope.ownNodes.get(parameter);
    if (node === undefined) return null;
    parameters.push({ module: scope.module, node });
  }
  return { container: implementation.container, family: { implementation: { module: scope.module, node: owner }, headers },
    body: available({ module: scope.module, node: implementation.node }), parameters: available(parameters) };
}

type CheckedSynchronousIteration = Extract<ResolvedSourceIterationInfo, { readonly iterationKind: "for-of" }>;
type CheckedPropertyKeyIteration = Extract<ResolvedSourceIterationInfo, { readonly iterationKind: "for-in" }>;
type CheckedIterationAtom = Exclude<CheckedSynchronousIteration["mechanism"], { readonly kind: "union" }>;
type CheckedIteratorExecution = Extract<CheckedIterationAtom, { readonly kind: "synchronous-iterator-protocol" }>["execution"];
type CheckedSelectedIterator = Extract<CheckedIteratorExecution, { readonly kind: "selected" }>;
type CheckedIteratorRead = NonNullable<CheckedSelectedIterator["resultArms"][number]["value"]>;

function iteratorDeclaration(scope: CaptureScope, declaration: Node): RawNodeRef | null {
  const reference = referenceTo(scope, scope.program, declaration);
  if (reference !== null || scope.meter.refusal !== null) return reference;
  return throwInvariant(invariant("A selected iterator member retains its actual checked declaration occurrence."));
}

function captureGeneratorChannel(scope: CaptureScope, source: () => ResolvedSourceGeneratorInfo["returnTypeBinding"],
  effective: () => Type, arguments_: readonly RawTypeArgument[] | null): RawGeneratorChannelBinding | null {
  if (!admit(scope, "edges")) return null;
  const binding = source();
  if (binding === undefined || !admit(scope, "edges")) return null;
  const declaration = binding.declaration;
  const protocolParameter = requiredCallReference(scope, declaration);
  if (protocolParameter === null || !admit(scope, "edges")) return null;
  const formal = binding.resultParameter;
  const resultParameter = formal === undefined ? null : formal === declaration ? protocolParameter : requiredCallReference(scope, formal);
  if (scope.meter.refusal !== null) return null;
  let directArgument: number | null = null;
  if (resultParameter !== null && arguments_ !== null) {
    if (!admit(scope, "edges", 2)) return null;
    if (binding.argumentType === effective()) {
      for (let position = 0; position < arguments_.length; position++) {
        if (!admit(scope, "edges")) return null;
        const argument = arguments_[position];
        if (!sameSource(argument?.parameter, resultParameter)) continue;
        directArgument = position;
        break;
      }
      if (directArgument === null)
        return throwInvariant(invariant("A forwarded generator channel must name a parameter of its actual result application."));
    }
  }
  return admit(scope, "facts") ? { protocolParameter, resultParameter, directArgument } : null;
}

function captureAsyncFunction(scope: CaptureScope, declaration: Node, occurrence: RawNodeRef): RawProtocolCapture | null {
  const result = scope.checker.acquireResolvedAsyncFunction(declaration, nativeCaptureAdmission(scope));
  if (result.kind === "refused") {
    if (result.stop !== scope.meter.refusal)
      return throwInvariant(invariant("An async function acquisition must retain its first capture refusal."));
    return null;
  }
  if (!admit(scope, "facts", 2)) return null;
  if (result.kind === "unavailable") return { node: occurrence, fact: notProvided() };
  const selected = result.value;
  if (!admit(scope, "edges", 3)) return null;
  if (selected.declaration !== declaration)
    return throwInvariant(invariant("An async function must retain its own previously captured callable signature."));
  const original = selected.signature;
  const signature = scope.tables.signatureIds.get(original);
  if (signature === undefined || scope.checker.getSignatureDeclaration(original) !== declaration)
    return throwInvariant(invariant("An async function must retain its own previously captured callable signature."));
  const answer = sourceType(scope, { kind: "signature-return", signature: original });
  if (scope.meter.refusal !== null || !admit(scope, "edges")) return null;
  if (answer === undefined || answer.causes.length !== 0) return { node: occurrence, fact: notProvided() };
  const handle = selected.handle;
  if (answer.type !== handle)
    return throwInvariant(invariant("An async completion must project its own actual signature result."));
  const outer = readInterfaceApplication(scope, handle);
  if (outer === null) return null;
  if (outer === undefined) return { node: occurrence, fact: notProvided() };
  const group = retainInterfaceGroup(scope, outer);
  if (group === null || !admit(scope, "edges", 2)) return null;
  const depth = promiseCompletionDepth(scope, outer, selected.parameter, () => selected.argument, selected.completion, "An async completion");
  if (scope.meter.refusal !== null || !admit(scope, "facts", depth === null ? 2 : 3)) return null;
  return { node: occurrence, fact: available({ kind: "async-function", declaration: occurrence, signature,
    completion: depth === null ? notProvided() : available({ group, depth }) }) };
}

function promiseCompletionDepth(scope: CaptureScope, outer: TypeInterfaceApplication, parameter: Type,
  firstArgument: () => Type, completion: Type, role: "An async completion" | "A native await"): number | null {
  let application = outer;
  let depth = 1;
  for (;;) {
    if (!admit(scope, "edges", 3)) return null;
    const arguments_ = application.arguments;
    const slot = arguments_[0];
    if (arguments_.length !== 1 || slot === undefined || slot.scope !== "local" || slot.parameter !== parameter)
      return throwInvariant(invariant(role + " requires the selected Promise parameter of its actual handle."));
    const argument = slot.argument;
    if (depth === 1 && argument !== firstArgument())
      return throwInvariant(invariant(role + " requires the selected Promise argument of its actual handle."));
    if (argument === completion) return depth;
    if (!admit(scope, "edges")) return null;
    if (argument === application.source || scope.shape.getTypeReferenceTarget(argument) !== outer.target) break;
    const nested = readInterfaceApplication(scope, argument, outer.target);
    if (nested === null) return null;
    if (nested === undefined) break;
    application = nested;
    depth++;
  }
  return null;
}

function retainGuardTest(scope: CaptureScope, node: Node, occurrence: RawNodeRef): boolean {
  const syntax = scope.syntaxOf(occurrence.node);
  if (syntax?.kind !== "BinaryExpression" || syntax.operatorToken.kind !== "EqualsEqualsEqualsToken"
    && syntax.operatorToken.kind !== "ExclamationEqualsEqualsToken" && syntax.operatorToken.kind !== "InstanceOfKeyword") return true;
  const classTest = syntax.operatorToken.kind === "InstanceOfKeyword";
  const absent = (operand: typeof syntax.left) => operand.kind === "NullKeyword" ||
    operand.kind === "Identifier" && operand.text === "undefined";
  const query = syntax.left.kind === "TypeOfExpression" && syntax.right.kind === "StringLiteral" ? syntax.left
    : syntax.right.kind === "TypeOfExpression" && syntax.left.kind === "StringLiteral" ? syntax.right : null;
  const compared = classTest ? syntax.right : query !== null ? query === syntax.left ? syntax.right : syntax.left
    : absent(syntax.right) ? syntax.right : absent(syntax.left) ? syntax.left : null;
  const subject = classTest ? syntax.left : query !== null ? query.expression : compared === syntax.right ? syntax.left : syntax.right;
  if (compared === null || subject.kind !== "Identifier") return true;
  if (!admit(scope, "edges", 2)) return false;
  const checkedSubject = scope.sourceNodes[subject.id], checkedComparison = scope.sourceNodes[compared.id];
  if (checkedSubject === undefined || checkedComparison === undefined) return throwInvariant(invariant("A source guard retains both numbered operands."));
  if (!classTest && compared.kind === "Identifier" && scope.checker.getResolvedIntrinsicValueInfo(checkedComparison)?.kind !== "undefined") return true;
  const symbol = scope.checker.getSymbolAtLocation(checkedSubject);
  if (symbol === undefined) return true;
  const existing = scope.guardTests?.get(symbol);
  if (!admit(scope, "facts", 1 + Number(existing === undefined) + Number(scope.guardTests === null))) return false;
  const tests = existing ?? new Set<Node>();
  if (existing === undefined) (scope.guardTests ??= new Map()).set(symbol, tests);
  tests.add(node);
  return true;
}

function reachingGuards(scope: CaptureScope, node: Node, symbol: CheckerSymbol): readonly Hir.CheckedGuardEdge[] | undefined {
  if (!admit(scope, "edges")) return undefined;
  const flow = scope.checker.getResolvedFlowConditionInfo(node);
  if (flow === undefined) return undefined;
  if (flow.reference !== node) return throwInvariant(invariant("A flow answer must retain its own checked reference."));
  const tests = scope.guardTests?.get(symbol);
  let guards: Hir.CheckedGuardEdge[] | undefined;
  for (let index = 0; index < flow.conditions.length; index += 1) {
    if (!admit(scope, "edges")) return undefined;
    const condition = flow.conditions[index];
    if (condition === undefined || !tests?.has(condition.expression)) continue;
    let unchanged = true;
    for (let assignment = 0; assignment < condition.assignments.length; assignment += 1) {
      if (!admit(scope, "edges")) return undefined;
      const target = condition.assignments[assignment];
      if (target === undefined || scope.checked.ast.kindName(target) !== "KindIdentifier"
        || scope.checker.getSymbolAtLocation(target) === symbol) { unchanged = false; break; }
    }
    if (!unchanged) continue;
    if (!admit(scope, "facts", 1 + Number(guards === undefined))) return undefined;
    const predicate = scope.ownNodes.get(condition.expression);
    if (predicate === undefined) return throwInvariant(invariant("A reached guard retains its original condition."));
    (guards ??= []).push({ predicate, assumed: condition.assumed });
  }
  return guards;
}

function captureAwait(scope: CaptureScope, node: Node, occurrence: RawNodeRef, read: RawTypeId, answer: ResolvedSourceTypeInfo): RawProtocolCapture | null {
  const acquired = scope.checker.acquireResolvedAwait(node, nativeCaptureAdmission(scope));
  if (acquired.kind === "refused") {
    if (acquired.stop !== scope.meter.refusal) return throwInvariant(invariant("An await must retain its actual capture refusal."));
    return null;
  }
  if (!admit(scope, "facts", 2)) return null;
  if (acquired.kind === "unavailable" || answer.causes.length !== 0) return { node: occurrence, fact: notProvided() };
  const selected = acquired.value;
  if (!admit(scope, "edges", 6)) return null;
  const syntax = scope.syntaxOf(occurrence.node);
  const expression = selected.expression;
  const operand = scope.ownNodes.get(expression);
  if (selected.occurrence !== node || syntax?.kind !== "AwaitExpression" || syntax.expression.id !== operand
    || selected.completion !== answer.type)
    return throwInvariant(invariant("An await must retain its own checked result and authored operand."));
  const source = sourceType(scope, { kind: "expression", node: expression });
  if (scope.meter.refusal !== null) return null;
  if (source === undefined || source.causes.length !== 0) return { node: occurrence, fact: notProvided() };
  if (source.type !== selected.operandType)
    return throwInvariant(invariant("An await must retain its own actual operand type."));
  if (!admit(scope, "edges") || !admit(scope, "facts", 4)) return null;
  let route: RawAwaitRoute;
  switch (selected.kind) {
    case "immediate": {
      if (source.type !== answer.type) return throwInvariant(invariant("An immediate await must retain its operand carrier."));
      route = { kind: "immediate" };
      break;
    }
    case "native-promise": {
      if (!admit(scope, "edges")) return null;
      const outer = readInterfaceApplication(scope, source.type, selected.target);
      if (outer === null) return null;
      if (outer === undefined) return throwInvariant(invariant("A native await must retain its original Promise application."));
      const group = retainInterfaceGroup(scope, outer);
      if (group === null || !admit(scope, "edges")) return null;
      const depth = promiseCompletionDepth(scope, outer, selected.parameter, () => selected.argument, answer.type, "A native await");
      if (depth === null) return scope.meter.refusal === null ? { node: occurrence, fact: notProvided() } : null;
      route = { kind: "native-promise", group, depth };
      break;
    }
    case "thenable": {
      if (!admit(scope, "edges", 3)) return null;
      const member = scope.checker.getPrimarySymbolDeclaration(selected.member);
      if (member === undefined) return { node: occurrence, fact: notProvided() };
      const declaration = requiredCallReference(scope, member);
      if (declaration === null) return null;
      const method = rawSignature(scope, selected.method, occurrence, "call");
      if (method === null) return null;
      const callback = rawSignature(scope, selected.callback, occurrence, "call");
      if (callback === null) return null;
      route = { kind: "thenable", member: declaration, method, callback };
      break;
    }
  }
  return { node: occurrence, fact: available({ kind: "await", occurrence, operand: { module: occurrence.module, node: operand },
    completion: available(read), route }) };
}

function captureGenerator(scope: CaptureScope, declaration: Node, occurrence: RawNodeRef): RawProtocolCapture | null {
  const result = scope.checker.acquireResolvedGenerator(declaration, nativeCaptureAdmission(scope));
  if (result.kind === "refused") {
    if (result.stop !== scope.meter.refusal)
      return throwInvariant(invariant("A generator acquisition must retain its first capture refusal."));
    return null;
  }
  if (!admit(scope, "facts", 2)) return null;
  if (result.kind === "unavailable") return { node: occurrence, fact: notProvided() };
  if (!admit(scope, "edges")) return null;
  const selected = result.value;
  if (selected.declaration !== declaration)
    return throwInvariant(invariant("A generator must retain its own previously captured callable signature."));
  if (!admit(scope, "edges", 3)) return null;
  const original = selected.signature;
  const signature = scope.tables.signatureIds.get(original);
  if (scope.checker.getSignatureDeclaration(original) !== declaration || signature === undefined)
    return throwInvariant(invariant("A generator must retain its own previously captured callable signature."));
  if (!admit(scope, "edges")) return null;
  const owner = selected.resultDeclaration;
  const resultDeclaration = owner === undefined ? null : requiredCallReference(scope, owner);
  if (scope.meter.refusal !== null || !admit(scope, "edges", 3)) return null;
  const resultType = scope.tables.signatures[signature]?.result;
  const resultForm = resultType?.kind === "available" ? scope.tables.types[resultType.value]?.form : undefined;
  const arguments_ = resultDeclaration !== null && resultForm?.kind === "available" && resultForm.value.kind === "declared"
    && sameSource(resultForm.value.declaration, resultDeclaration) ? resultForm.value.arguments : null;
  const channels = selected.iterationTypes;
  const yieldTypeBinding = captureGeneratorChannel(scope, () => selected.yieldTypeBinding, () => channels.yieldType, arguments_);
  const returnTypeBinding = captureGeneratorChannel(scope, () => selected.returnTypeBinding, () => channels.returnType, arguments_);
  const nextTypeBinding = captureGeneratorChannel(scope, () => selected.nextTypeBinding, () => channels.nextType, arguments_);
  if (nextTypeBinding !== null && nextTypeBinding.directArgument !== null) {
    if (!admit(scope, "edges")) return null;
    const source = arguments_?.[nextTypeBinding.directArgument]?.explicitTypeNode;
    if (source != null) {
      if (!admit(scope, "facts", scope.generatorResumeSources === null ? 2 : 1)) return null;
      (scope.generatorResumeSources ??= new Map()).set(declaration, source);
    }
  }
  if (!admit(scope, "facts")) return null;
  return { node: occurrence, fact: available({ kind: "generator", declaration: occurrence, form: selected.generatorKind,
    signature, resultDeclaration, yieldTypeBinding, returnTypeBinding, nextTypeBinding }) };
}

function captureDirectYield(scope: CaptureScope, node: Node, occurrence: RawNodeRef, syntax: Hir.YieldExpression<Hir.SyntaxPhase>,
  read: ResolvedSourceTypeInfo, retainResumeSource: (source: RawNodeRef) => void): RawProtocolCapture | null {
  const result = scope.checker.acquireResolvedYield(node, nativeCaptureAdmission(scope));
  if (result.kind === "refused") {
    if (result.stop !== scope.meter.refusal)
      return throwInvariant(invariant("A yield acquisition must retain its first capture refusal."));
    return null;
  }
  if (!admit(scope, "facts", 2)) return null;
  if (result.kind === "unavailable") return { node: occurrence, fact: notProvided() };
  if (!admit(scope, "edges", 2)) return null;
  const selected = result.value;
  if (selected.yieldExpression !== node || selected.yieldKind !== "value")
    return throwInvariant(invariant("A value yield must retain its own original occurrence and operand."));
  if (!admit(scope, "edges")) return null;
  const operand = syntax.expression?.id ?? null;
  const offered = selected.operand;
  if (offered !== undefined && !admit(scope, "edges", 2)) return null;
  if ((offered === undefined ? null : scope.ownNodes.get(offered.expression)) !== operand)
    return throwInvariant(invariant("A value yield must retain its own original occurrence and operand."));
  if (!admit(scope, "edges", 3)) return null;
  const generator = selected.generator;
  const declaration = generator.declaration;
  const owner = scope.ownNodes.get(declaration);
  let parent = syntax.parent;
  while (parent !== null) {
    if (!admit(scope, "edges", 2)) return null;
    const enclosing = scope.syntaxOf(parent);
    if (enclosing === undefined)
      return throwInvariant(invariant("A yield must belong to its own enclosing generator."));
    if (enclosing.kind === "FunctionDeclaration" || enclosing.kind === "FunctionExpression" || enclosing.kind === "MethodDeclaration") {
      if (parent === owner && enclosing.asteriskToken !== null) break;
      return throwInvariant(invariant("A yield must belong to its own enclosing generator."));
    }
    if (enclosing.kind === "ArrowFunction" || enclosing.kind === "Constructor" || enclosing.kind === "GetAccessor" || enclosing.kind === "SetAccessor")
      return throwInvariant(invariant("A yield must belong to its own enclosing generator."));
    parent = enclosing.parent;
  }
  if (owner === undefined || parent !== owner)
    return throwInvariant(invariant("A yield must belong to its own enclosing generator."));
  if (read.causes.length === 0 && scope.generatorResumeSources !== null) {
    if (!admit(scope, "edges", 3)) return null;
    const source = scope.generatorResumeSources.get(declaration);
    const resumed = selected.sourceResumeType;
    if (source !== undefined && resumed === read.type && resumed === generator.iterationTypes.nextType) retainResumeSource(source);
  }
  if (!admit(scope, "facts", operand === null ? 3 : 4)) return null;
  return { node: occurrence, fact: available({ kind: "yield", occurrence, generator: { module: scope.module, node: owner },
    form: "value", operand: operand === null ? null : { module: scope.module, node: operand }, mechanism: available(null) }) };
}

function retainInterfaceReceiver(scope: CaptureScope, receiver: Type): boolean {
  const application = readInterfaceApplication(scope, receiver);
  return application === undefined || application !== null && retainInterfaceDescription(scope, application) !== null;
}

function captureIteratorCall(scope: CaptureScope, root: RawNodeRef, call: CheckedSelectedIterator["acquire"], receiver: Type): RawIteratorCall | null {
  if (!admit(scope, "edges", 4) || !admit(scope, "facts")) return null;
  const member = iteratorDeclaration(scope, call.memberDeclaration);
  if (member === null) return null;
  const declaration = iteratorDeclaration(scope, call.declaration);
  if (declaration === null) return null;
  if (!retainInterfaceReceiver(scope, receiver)) return null;
  const signature = rawSignature(scope, call.signature, root, "call");
  if (signature === null) return null;
  const lexical = call.declaringApplication;
  if (lexical === null || lexical === receiver) return { member, declaration, signature, declaringApplication: null };
  if (!retainInterfaceReceiver(scope, lexical)) return null;
  const position = component(scope, root, { kind: "receiver", signature });
  if (position === null) return null;
  const declaringApplication = rawType(scope, () => withoutTypeCause(lexical), position, null);
  return declaringApplication === null ? null : { member, declaration, signature, declaringApplication };
}

function captureIteratorRead(scope: CaptureScope, root: RawNodeRef, result: RawComponentId,
  selected: CheckedIteratorRead): RawIteratorRead | null {
  if (!admit(scope, "edges", 3) || !admit(scope, "facts")) return null;
  const declaration = iteratorDeclaration(scope, selected.declaration);
  if (declaration === null) return null;
  const path = component(scope, root, { kind: "member", declaration, access: "read" }, result);
  const type = rawType(scope, () => withoutTypeCause(selected.type), path, null);
  return type === null ? null : { declaration, type };
}

function captureIteratorExecution(scope: CaptureScope, root: RawNodeRef, execution: CheckedIteratorExecution,
  iterable: Type): RawSynchronousIteratorExecution | null {
  if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
  switch (execution.kind) {
    case "type-only": return { kind: "type-only" };
    case "unavailable": return admit(scope, "edges") ? { kind: "unavailable", role: execution.role } : null;
    case "selected": break;
  }
  if (!admit(scope, "edges", 5)) return null;
  const acquisition = execution.acquire;
  const step = execution.next;
  const iterator = acquisition.resultType;
  if (acquisition.receiverType !== iterable || step.receiverType !== iterator)
    return throwInvariant(invariant("A selected iterator step must receive the actual acquired iterator."));
  const acquire = captureIteratorCall(scope, root, acquisition, iterable);
  if (acquire === null) return null;
  const next = captureIteratorCall(scope, root, step, iterator);
  if (next === null) return null;
  if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
  const offered = execution.resultArms;
  const position = component(scope, root, { kind: "result", signature: next.signature });
  if (position === null) return null;
  let resultArms: [RawIteratorResultArm, ...RawIteratorResultArm[]] | null = null;
  for (let index = 0; index < offered.length; index += 1) {
    if (!admit(scope, "edges", 2) || !admit(scope, "facts")) return null;
    const arm = offered[index];
    if (arm === undefined) return throwInvariant(invariant("A selected next result must retain its actual dense arms."));
    const path = component(scope, root, { kind: "union-member", index }, position);
    if (path === null || !admit(scope, "facts")) return null;
    const receiver = arm.type;
    const type = enqueueRawType(scope, withoutTypeCause(receiver), path, null, null, null);
    if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
    const done = arm.done;
    let test: RawIteratorResultArm["done"];
    if (done.kind === "absent") test = { kind: "absent" };
    else {
      if (!admit(scope, "edges", 2)) return null;
      if (!retainInterfaceReceiver(scope, receiver)) return null;
      const member = captureIteratorRead(scope, root, path, done.member);
      if (member === null) return null;
      test = { kind: "read", member, optional: done.optional };
    }
    if (!admit(scope, "edges", 2)) return null;
    const element = arm.value;
    if (element !== null && done.kind === "absent" && !retainInterfaceReceiver(scope, receiver)) return null;
    const value = element === null ? null : captureIteratorRead(scope, root, path, element);
    if (element !== null && value === null) return null;
    const row: RawIteratorResultArm = { type, done: test, mayComplete: arm.mayComplete, value };
    if (resultArms === null) resultArms = [row];
    else resultArms.push(row);
  }
  if (resultArms === null) return throwInvariant(invariant("A selected next result must retain at least one actual arm."));
  if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
  const close = execution.close;
  if (close.kind === "none") return { kind: "selected", acquire, next, resultArms, close: { kind: "none" } };
  if (!admit(scope, "edges", 2)) return null;
  const operation = close.call;
  if (operation.receiverType !== iterator)
    return throwInvariant(invariant("A selected iterator close must receive the actual acquired iterator."));
  const call = captureIteratorCall(scope, root, operation, iterator);
  return call === null ? null : { kind: "selected", acquire, next, resultArms, close: { kind: close.kind, call } };
}

function captureIterationElement(scope: CaptureScope, original: RawNodeRef, type: Type, source: Node | null): RawTypeId | null {
  const position = component(scope, original, { kind: "element" });
  if (!admit(scope, "edges")) return null;
  const tuple = scope.shape.isTuple(type);
  if (tuple && !admit(scope, "facts")) return null;
  return rawType(scope, () => withoutTypeCause(type), position, source,
    tuple ? { kind: "projected-operand", role: "iteration-element", occurrence: original, type } : null);
}

function captureIterationAtom(scope: CaptureScope, occurrence: RawNodeRef, source: RawTypeId,
  mechanism: CheckedIterationAtom, selectedElement: Type | null, element: RawTypeId | null): RawAtomicIteration | null {
  if (!admit(scope, "edges") || !admit(scope, "facts")) return null;
  switch (mechanism.kind) {
    case "synchronous-iterator-protocol": {
      if (!admit(scope, "edges", 2)) return null;
      const execution = captureIteratorExecution(scope, occurrence, mechanism.execution, mechanism.sourceIterableType);
      return execution === null ? null : { kind: mechanism.kind, source, execution };
    }
    case "array-like-index": {
      const selected = mechanism.selectedIndexType;
      const indexedElement = selected === selectedElement ? element : captureIterationElement(scope, occurrence, selected, null);
      return indexedElement === null ? null : { kind: mechanism.kind, source, indexedElement };
    }
    case "string-code-unit-index":
    case "untyped-dynamic-iteration": return { kind: mechanism.kind, source };
  }
}

function captureIterationMechanism(scope: CaptureScope, occurrence: RawNodeRef, operand: RawNodeRef, iterable: RawTypeId,
  mechanism: CheckedSynchronousIteration["mechanism"], selectedElement: Type, element: RawTypeId): RawIterationMechanism | null {
  if (!admit(scope, "edges")) return null;
  if (mechanism.kind !== "union") return captureIterationAtom(scope, occurrence, iterable, mechanism, selectedElement, element);
  if (!admit(scope, "edges") || !admit(scope, "facts", 2)) return null;
  const offered = mechanism.alternatives;
  const alternatives: RawAtomicIteration[] = [];
  for (let index = 0; index < offered.length; index += 1) {
    if (!admit(scope, "edges")) return null;
    const alternative = offered[index];
    if (alternative === undefined) return throwInvariant(invariant("The selected iterator alternatives must be dense."));
    const position = component(scope, operand, { kind: "union-member", index });
    const source = rawType(scope, () => withoutTypeCause(alternative.sourceIterableType), position, null);
    if (source === null) return null;
    const selected = captureIterationAtom(scope, occurrence, source, alternative, null, null);
    if (selected === null) return null;
    alternatives.push(selected);
  }
  return { kind: "union", alternatives };
}

function readLoopSelection(scope: CaptureScope, statement: Node, rhs: Node, form: "for-of"): CheckedSynchronousIteration | null;
function readLoopSelection(scope: CaptureScope, statement: Node, rhs: Node, form: "for-in"): CheckedPropertyKeyIteration | null;
function readLoopSelection(scope: CaptureScope, statement: Node, rhs: Node, form: "for-of" | "for-in"):
  CheckedSynchronousIteration | CheckedPropertyKeyIteration | null {
  const acquired = scope.checker.acquireResolvedIteration(statement, nativeCaptureAdmission(scope));
  if (acquired.kind === "refused") {
    if (acquired.stop !== scope.meter.refusal)
      return throwInvariant(invariant("An iteration acquisition must retain its actual first capture refusal."));
    return null;
  }
  if (!admit(scope, "edges")) return null;
  const selected = acquired.kind === "complete" ? acquired.value : null;
  if (selected !== null && (selected.iterationKind !== form || selected.subject.node !== statement
    || selected.iterationKind === "for-of" && selected.subject.expression !== rhs))
    return throwInvariant(invariant("A selected iteration must retain its actual statement and operand."));
  return selected;
}

function sameIterationStringLiteral(scope: CaptureScope, authored: Type, selected: Type): boolean {
  if (!admit(scope, "edges")) return false;
  const original = scope.shape.getStringLiteralTypeValue(authored);
  if (original === undefined || !admit(scope, "edges")) return false;
  const offered = scope.shape.getStringLiteralTypeValue(selected);
  if (offered === undefined || !admit(scope, "edges", 2)) return false;
  return scope.shape.getBaseTypeOfLiteralType(authored) === scope.shape.getBaseTypeOfLiteralType(selected)
    && admit(scope, "edges", original.length + offered.length) && original === offered;
}

function unavailableLoopSelection(occurrence: RawNodeRef, operand: RawNodeRef, form: "for-of" | "for-in"): RawProtocolCapture {
  return { node: occurrence, fact: available({ kind: "iteration", occurrence, operand, form,
    selection: { kind: "unavailable", reason: "incomplete-association", causes: [] } }) };
}

function capturePropertyKeyIteration(scope: CaptureScope, statement: Node, rhs: Node, occurrence: RawNodeRef, operand: RawNodeRef,
  iterable: RawTypeId, checked: Type): RawProtocolCapture | null {
  if (!admit(scope, "facts", 2)) return null;
  const selected = readLoopSelection(scope, statement, rhs, "for-in");
  if (scope.meter.refusal !== null) return null;
  if (selected === null) return unavailableLoopSelection(occurrence, operand, "for-in");
  if (!admit(scope, "edges", 3)) return null;
  if (selected.sourceIterableType !== checked || selected.mechanism.kind !== "property-key-enumeration")
    return unavailableLoopSelection(occurrence, operand, "for-in");
  const element = captureIterationElement(scope, operand, selected.sourceElementType, null);
  if (element === null || !admit(scope, "facts", 3)) return null;
  return { node: occurrence, fact: available({ kind: "iteration", occurrence, operand, form: "for-in",
    selection: available({ iterable, element, mechanism: { kind: "property-key-enumeration" } }) }) };
}

function captureSynchronousIteration(scope: CaptureScope, statement: Node, rhs: Node, occurrence: RawNodeRef, operand: RawNodeRef,
  iterable: RawTypeId, checked: Type, source: Node | null): RawProtocolCapture | null {
  if (!admit(scope, "facts", 2) || scope.tables.iterations !== null && !admit(scope, "edges")) return null;
  const selected = scope.tables.iterations?.get(statement) ?? readLoopSelection(scope, statement, rhs, "for-of");
  if (scope.meter.refusal !== null) return null;
  if (selected === null)
    return { node: occurrence, fact: available({ kind: "iteration", occurrence, operand, form: "for-of", selection: notProvided() }) };
  if (!admit(scope, "edges", 2)) return null;
  const selectedSource = selected.sourceIterableType;
  const sameSourceType = selectedSource === checked;
  const stringLaw = OpenedProgram.sourceProfile(scope.program).stringIteration === "utf16-code-points";
  const sameLiteral = !sameSourceType && stringLaw && sameIterationStringLiteral(scope, checked, selectedSource);
  if (scope.meter.refusal !== null) return null;
  if (!sameSourceType && !sameLiteral) return unavailableLoopSelection(occurrence, operand, "for-of");
  const selectedElement = selected.sourceElementType;
  if (!admit(scope, "edges")) return null;
  const route = selected.mechanism;
  let nativeString = false;
  let sameRoute: boolean | null = null;
  if (stringLaw
    && (route.kind === "string-code-unit-index" || route.kind === "synchronous-iterator-protocol")) {
    if (!admit(scope, "edges")) return null;
    sameRoute = route.sourceIterableType === selectedSource;
    if (sameRoute) {
      if (!sameLiteral && !admit(scope, "edges")) return null;
      if (sameLiteral || scope.shape.isStringLike(checked)) {
        if (!admit(scope, "edges")) return null;
        nativeString = scope.shape.isStringLike(selectedElement);
      }
    }
  }
  if (!sameSourceType && !nativeString) return unavailableLoopSelection(occurrence, operand, "for-of");
  let nativeIndex = false;
  if (!nativeString && route.kind === "synchronous-iterator-protocol" && (sameRoute ?? route.sourceIterableType === checked)
    && OpenedProgram.sourceProfile(scope.program).arrayIteration === "indexed") {
    const array = scope.shape.acquireNativeArrayType(checked, nativeCaptureAdmission(scope));
    if (array.kind === "refused") {
      if (array.stop !== scope.meter.refusal) return throwInvariant(invariant("Native array acquisition must preserve its first capture refusal."));
      return null;
    }
    nativeIndex = array.kind === "complete" && array.value.element === selectedElement;
  }
  let elementSource: Node | null = null;
  if (source !== null && scope.sourcePrimitiveFacts && (nativeIndex || route.kind === "array-like-index")) {
    if (!admit(scope, "edges")) return null;
    if (nativeIndex || route.kind === "array-like-index" && route.sourceIterableType === checked) {
      const application = readInterfaceApplication(scope, checked);
      if (scope.meter.refusal !== null) return null;
      if (application != null && application.nativeArrayReadonly !== null) {
        if (!admit(scope, "edges", 3)) return null;
        const slots = application.arguments;
        const symbol = scope.checker.getTypeSymbol(application.target);
        if (slots.length === 1 && slots[0]?.argument === selectedElement && symbol !== undefined)
          elementSource = authoredNativeArrayElement(scope, source, checked, symbol, slots)?.authored ?? null;
        if (scope.meter.refusal !== null) return null;
      }
    }
  }
  const element = captureIterationElement(scope, operand, selectedElement, elementSource);
  if (element === null) return null;
  const mechanism: RawIterationMechanism | null = nativeString
    ? admit(scope, "edges") && admit(scope, "facts") ? { kind: "string-code-points", source: iterable } : null
    : nativeIndex
    ? admit(scope, "edges", 2) && admit(scope, "facts") ? { kind: "array-like-index", source: iterable, indexedElement: element } : null
    : captureIterationMechanism(scope, occurrence, operand, iterable, route, selectedElement, element);
  if (mechanism === null || !admit(scope, "facts", 2)) return null;
  return { node: occurrence, fact: available({ kind: "iteration", occurrence, operand, form: "for-of",
    selection: available({ iterable, element, mechanism }) }) };
}

/**
 * Capture one opened module's syntax and original checker evidence. Lowering independently admits the
 * checked annotation forms it supports.
 */
function captureRawModule(deps: CaptureDeps, program: CheckedProgram, module: ModuleId,
  interfaceCapture: InterfaceCaptureSession): Result<RawModule> {
  if (OpenedProgram.table(program) !== deps.extensions) throw new TypeError("front: the extension table is not the one the program was opened with");
  const checked = OpenedProgram.checked(program);
  const ast = checked.ast;
  const input = OpenedProgram.file(program, module);
  if (input === undefined) throw new TypeError("front: the module is not a module of the opened program");
  const file = input.file;
  const path = ast.getFileName(file);
  const own = fileNumberingOf(deps, program, path, module);
  if (own.kind === "refused") return { kind: "refused", diagnostics: [own.diagnostic] };
  const { nodes, ids: ownNodes } = own.numbering;
  const displacement = input.displacement;
  const admission: CaptureAdmission = { deps, module, path, meter: { facts: 0, edges: 0, refusal: null } };
  const ranges = { ast, file, displacement };
  const pragmas = capturePragmas(ranges, () => admit(admission, "facts"));
  if (pragmas === null) return { kind: "refused", diagnostics: [admission.meter.refusal
    ?? throwInvariant(invariant("Directive capture must retain the first fact refusal."))] };
  // The syntax capture takes each node's identity from the numbering, and must reach the nodes in its order.
  const numericLiterals = new Map<Node, RawNumericLiteral>();
  const context: SyntaxCaptureContext = { ...ranges, ...pragmas, module, sourceText: input.text, numericLiterals, numbering: own.numbering };
  const syntax = captureNode(context, file, null);
  const { tree } = syntax;
  if (tree.kind !== "SourceFile") return throwInvariant(invariant("A module's captured tree is not a source file."));
  const queries = checked.getSourceFileQueries(file);
  const scope: CaptureScope = { ...admission, program, file, numericLiterals, guardTests: null, generatorResumeSources: null, syntaxOf: syntax.syntaxOf, checked, checker: queries.checker,
    shape: queries.typeShape, ownNodes, sourceNodes: nodes, ...closedCoreInventory(program), diagnosticRoots: new Map(), callCore: new Map(), storage: [],
    fieldSelectors: null, invalidLayout: null, rootAssignmentAnnotations: null,
    tables: { types: [], components: [], signatures: [], members: [], candidates: [], symbols: [], memoryDescriptors: [], completedSourceReferences: new Map(),
      authoredSourceTypes: null, callReads: null, iterations: null, literalArgumentContexts: null, tupleContexts: null, tupleLiteralReads: null, tupleSpreadViews: null,
      interfaceGroups: { byTarget: new Map(), rows: [] }, interfaceCapture,
      interfaceDescriptions: new Map(),
      classDescriptions: null,
      symbolIds: new Map(), signatureIds: new Map(),
      qualifiedSignatures: new Map(), activeTypes: new Map(), activeQualifiedTypes: new Map(),
      activeIndexedAliases: new Set(),
      activeMergedInventories: new Map(), activeMergedArguments: new Set(), lexicalTypeSources: null,
      mergedParameterOwners: undefined,
      nextType: 0, nextSignature: 0, nextMember: 0, pending: [], globalEnvironment: null } };
  const checkerDiagnostics = captureFileDiagnostics(program, module, input, ownNodes, scope.diagnosticRoots, () => admit(scope, "facts"));
  if (scope.meter.refusal !== null) return { kind: "refused", diagnostics: captureRefusal(scope.meter.refusal, checkerDiagnostics) };
  const annotations: RawModule["annotations"][number][] = [];
  const views: RawCheckerViews[] = [];
  const references: RawReference[] = [];
  const links: RawModuleLink[] = [];
  const associations: RawCallableAssociation[] = [];
  const callableFamilies: RawModule["callableFamilies"][number][] = [];
  let implementedOverloads: Map<CheckerSymbol, OverloadBody | null> | null = null;
  const calls: RawCallSelection[] = [];
  const bindings: RawBinding[] = [];
  const propertyNames: RawPropertyName[] = [];
  const memberUses: RawMemberUse[] = [];
  let protocols: RawProtocolCapture[] | null = null;
  let enumQualifiers: Set<NodeId> | null = null;
  const isEnumQualifier = (node: NodeId): boolean => enumQualifiers?.has(node) === true;
  const enums: RawEnum[] = [];
  let executingPatterns: Set<Node> | null = null;
  let declarationNameRoot: NodeId | null = null;
  capture: for (const [index, node] of nodes.entries()) {
    if (own.numbering.excluded?.has(node) === true) continue;
    const reference: RawNodeRef = { module, node: nodeId(index) };
    const kind = ast.kindName(node);
    const parent = ast.parent(node);
    const parentId = own.numbering.parents.get(node);
    if (kind === "KindAsyncKeyword" && parent !== undefined && parentId !== undefined && parentId !== null) {
      if (!admit(scope, "edges")) break;
      const header = scope.syntaxOf(parentId);
      if ((header?.kind === "FunctionDeclaration" || header?.kind === "FunctionExpression" || header?.kind === "MethodDeclaration"
        || header?.kind === "ArrowFunction") && header.body !== null && header.asteriskToken === null) {
        if (!admit(scope, "facts")) break;
        const callable = captureAsyncFunction(scope, parent, { module, node: parentId });
        if (callable === null || protocols === null && !admit(scope, "facts")) break;
        (protocols ??= []).push(callable);
      }
    }
    if (kind === "KindAsteriskToken" && parent !== undefined && parentId !== undefined && parentId !== null) {
      if (!admit(scope, "edges")) break;
      const header = scope.syntaxOf(parentId);
      if ((header?.kind === "FunctionDeclaration" || header?.kind === "FunctionExpression" || header?.kind === "MethodDeclaration")
        && header.asteriskToken?.id === reference.node) {
        if (!admit(scope, "facts")) break;
        const generator = captureGenerator(scope, parent, { module, node: parentId });
        if (generator === null || protocols === null && !admit(scope, "facts")) break;
        (protocols ??= []).push(generator);
      }
    }
    if (parent !== undefined && (kind === "KindArrayBindingPattern" || kind === "KindObjectBindingPattern")) {
      if (!admit(scope, "edges")) break;
      const parentKind = ast.kindName(parent);
      const variable = parentKind === "KindVariableDeclaration" ? ast.as.AsVariableDeclaration(parent) : undefined;
      const enclosing = parentKind === "KindBindingElement" ? ast.parent(parent) : undefined;
      const executing = variable !== undefined ? variable.name === node && (variable.Initializer !== undefined
        || kind === "KindArrayBindingPattern" && parent !== undefined && indexedTupleBindingSource(scope, parent) !== null)
        : enclosing !== undefined && executingPatterns !== null && executingPatterns.has(enclosing) && ast.name(parent) === node;
      if (scope.meter.refusal !== null) break;
      if (executing) {
        if (!admit(scope, "facts", executingPatterns === null ? 2 : 1)) break;
        (executingPatterns ??= new Set()).add(node);
      }
    }
    if (declarationNameRoot !== null && (parentId === null || parentId === undefined || parentId < declarationNameRoot)) declarationNameRoot = null;
    const declarationName = parent !== undefined && ast.name(parent) === node;
    const identifierParent = kind === "KindIdentifier" && parent !== undefined ? ast.kindName(parent) : null;
    const shorthandRead = declarationName && identifierParent === "KindShorthandPropertyAssignment";
    const labelName = identifierParent === "KindLabeledStatement" || identifierParent === "KindBreakStatement" || identifierParent === "KindContinueStatement";
    if (declarationNameRoot === null && identifierParent !== null && !labelName && parent !== undefined) {
      let targetSyntax = node;
      let parentKind = identifierParent;
      let targetParent = parent;
      while (parentKind === "KindParenthesizedExpression") {
        if (!admit(scope, "edges")) break capture;
        if (ast.as.AsParenthesizedExpression(targetParent)?.Expression !== targetSyntax)
          return throwInvariant(invariant("A parenthesized target must retain its actual enclosed expression."));
        targetSyntax = targetParent;
        const enclosing = ast.parent(targetParent);
        if (enclosing === undefined)
          return throwInvariant(invariant("An expression in a captured file must have its actual parent."));
        targetParent = enclosing;
        parentKind = ast.kindName(targetParent);
      }
      const unary = parentKind === "KindPrefixUnaryExpression" || parentKind === "KindPostfixUnaryExpression";
      const operator = unary || parentKind === "KindBinaryExpression" ? ast.operatorKindName(targetParent) : undefined;
      const target = unary ? operator === "KindPlusPlusToken" || operator === "KindMinusMinusToken"
        : operator === "KindEqualsToken" || operator !== undefined && operator.startsWith("Kind")
          && writtenCompoundAssignmentKinds.includes(operator.slice(4));
      if (target && ast.children(targetParent)[0] === targetSyntax) {
        const selected = capturedStorage(scope, node, reference, operator === "KindEqualsToken" ? targetParent : null);
        if (selected === null) break;
        scope.storage.push(selected);
      }
    }
    let numericBindingKey = false;
    if (kind === "KindNumericLiteral" && parent !== undefined && ast.kindName(parent) === "KindBindingElement") {
      if (!admit(scope, "edges")) break;
      numericBindingKey = ast.as.AsBindingElement(parent)?.PropertyName === node;
    }
    if (kind === "KindComputedPropertyName" || numericBindingKey) {
      if (parent !== undefined && (ast.kindName(parent) === "KindPropertySignature" || ast.kindName(parent) === "KindMethodSignature"))
        declarationNameRoot = reference.node;
      if (!admit(scope, "facts")) break;
      const selected = capturedPropertyKey(scope, node);
      let key: RawFact<RawComputedMemberKey | null> = { kind: "unavailable", reason: "missing-original-component", causes: [] };
      if (scope.meter.refusal !== null) break;
      if (selected !== null) key = available(selected);
      propertyNames.push({ node: reference, selected: key, numericIndex: selected?.kind === "numeric" });
    }
    const bindingSyntax = isModuleBindingKind(kind.replace(/^Kind/u, ""), kind !== "KindImportClause" || ast.name(node) !== undefined);
    if (bindingSyntax) {
      if (!admit(scope, "facts")) break;
      const name = ast.name(node);
      const target = kind === "KindNamespaceExportDeclaration" ? available<RawBindingTarget>({ kind: "module", module }) :
        bindingTarget(scope, name === undefined ? undefined : scope.checker.getSymbolAtLocation(name));
      if (target === null) break;
      bindings.push({ binding: reference, target });
    }
    const bindingName = parent !== undefined && isModuleBindingKind(ast.kindName(parent).replace(/^Kind/u, ""), ast.name(parent) !== undefined);
    if (kind === "KindEnumDeclaration") {
      const captured = captureEnum(scope, node, reference);
      if (captured === null) break;
      enums.push(captured);
    }
    let callContext: ResolvedSourceTypeInfo | undefined;
    let callContextTuple: Node | null = null;
    let preparedCall: ResolvedSourceCallInfo | null = null;
    let sharedCallResult: RawTypeId | null = null;
    let patternName: Node | undefined;
    if (kind === "KindBindingElement" && parent !== undefined && executingPatterns !== null) {
      if (!admit(scope, "edges")) break;
      if (executingPatterns.has(parent)) {
        const name = ast.name(node);
        if (name !== undefined && ast.kindName(name) === "KindIdentifier") patternName = name;
      }
    }
    const field = kind === "KindPropertyDeclaration" ? ast.as.AsPropertyDeclaration(node) : undefined;
    const inferredField = field !== undefined && field.Type === undefined && field.Initializer !== undefined;
    if (kind === "KindVariableDeclaration" || kind === "KindEnumMember" || patternName !== undefined || inferredField) {
      const position = component(scope, reference, null);
      if (position === null || !admit(scope, "facts")) break;
      const original = sourceType(scope, { kind: "expression", node });
      const answer = kind === "KindVariableDeclaration" ? variableReadType(scope, node, original) : original;
      if (scope.meter.refusal !== null) break;
      const tuple = patternName !== undefined && ast.kindName(parent) === "KindArrayBindingPattern"
        && answer !== undefined && answer.causes.length === 0 && scope.shape.isTuple(answer.type);
      const tupleSymbol = tuple && admit(scope, "edges") ? scope.checker.getSymbolAtLocation(patternName) : undefined;
      const tupleUse = tupleSymbol === undefined || answer === undefined ? null : symbolTypeRead(scope, answer.type, tupleSymbol, node);
      const selected = tuple || patternName === undefined || parent === undefined ? null : primitiveBindingSource(scope, node, parent, patternName, answer);
      const written = kind === "KindVariableDeclaration" ? qualifiedStorageAnnotation(scope, node, answer) : null;
      if (scope.meter.refusal !== null) break;
      const annotation = tupleUse !== null && "Kind" in tupleUse ? tupleUse : selected?.annotation ?? written;
      const use = tupleUse !== null && !("Kind" in tupleUse) ? tupleUse : selected?.arm ?? null;
      const read = enqueueRawType(scope, answer, position, annotation, use, null);
      const storageAlias = kind === "KindVariableDeclaration" ? inferredStorageAlias(scope, node, answer) : null;
      if (scope.meter.refusal !== null) break;
      const name = patternName ?? ast.name(node);
      const symbol = tuple ? tupleSymbol : name === undefined ? undefined : scope.checker.getSymbolAtLocation(name);
      const symbolId = symbol === undefined ? null : rawSymbol(scope, symbol);
      if (symbol !== undefined && symbolId === null) break;
      if (!admit(scope, "facts")) break;
      views.push({ node: reference, read: available(read), declared: available(null), contextual: available(null), symbol: available(symbolId),
        inferredStorageAlias: storageAlias });
    }
    const moduleExpression = moduleSpecifier(ast, node, parent);
    if (moduleExpression && parent !== undefined) {
      const link = scope.checker.getResolvedSourceModuleLink(node);
      if (link === undefined) return throwInvariant(invariant("A static module specifier requires its actual checked evaluation and target."));
      const symbol = link.resolution.kind === "resolved" ? link.resolution.module : undefined;
      const id = symbol === undefined ? null : rawSymbol(scope, symbol);
      if (scope.meter.refusal !== null) break;
      const target = id === null ? undefined : scope.tables.symbols[id]?.target;
      const declaration = referenceTo(scope, program, parent);
      if (scope.meter.refusal !== null) break;
      if (declaration === null) return throwInvariant(invariant("A captured module link has no actual syntax statement."));
      if (!admit(scope, "edges")) break;
      const cause = link.resolution.kind === "unresolved" ? link.resolution.cause : undefined;
      const resolution: RawModuleLink["resolution"] | null = cause !== undefined ? originalFailure(scope, cause)
        : target?.kind === "available" && target.value.kind === "module" ? available({ kind: "project", module: target.value.module })
          : { kind: "unavailable", reason: "incomplete-association", causes: [] };
      if (resolution === null) break;
      links.push({ declaration, specifier: reference, kind: ast.kindName(parent) === "KindExportDeclaration" ? "export" : "import", evaluation: link.evaluation,
        resolution });
    }
    let failedSelection = false;
    const numericAnnotationLiteral = parent !== undefined && scope.numericLiterals.has(parent) && ast.kindName(parent) === "KindLiteralType";
    const heritage = authoredHeritage(ast, node);
    const heritageName = kind === "KindIdentifier" && authoredHeritage(ast, parent) &&
      ast.as.AsExpressionWithTypeArguments(parent)?.Expression === node;
    const member = identifierParent === "KindPropertyAccessExpression" ? memberUses.at(-1) : undefined;
    const namespaceQualifier = member?.kind === "namespace-call" && member.occurrence.node === parentId
      && member.receiver.module === reference.module && member.receiver.node === reference.node;
    if (isEnumQualifier(reference.node) || namespaceQualifier) {
      if (!admit(scope, "facts") || !admit(scope, "edges")) break;
      const symbol = scope.checker.getSymbolAtLocation(node);
      if (kind !== "KindIdentifier" || symbol === undefined)
        return throwInvariant(invariant("A declaration qualifier must retain its actual checked declaration reference."));
      const symbolId = rawSymbol(scope, symbol);
      if (symbolId === null) break;
      const captured = scope.tables.symbols[symbolId];
      if (captured === undefined) return throwInvariant(invariant("A declaration qualifier requires its captured symbol."));
      const target = selectedSymbolTarget(scope, captured.target, "value");
      if (target === null) break;
      references.push({ occurrence: reference, meaning: "value", target });
      if (namespaceQualifier) {
        if (!admit(scope, "facts", 3)) break;
        const unread: RawFact<never> = { kind: "unavailable", reason: "not-provided", causes: [] };
        views.push({ node: reference, read: unread, declared: unread, contextual: unread, symbol: available(symbolId), inferredStorageAlias: null });
      }
    } else if (heritageName || annotationName(ast, node, parent)) {
      if (!admit(scope, "edges")) break;
      const selected = scope.checker.getSymbolAtLocation(node);
      if (selected !== undefined) {
        if (!admit(scope, "facts")) break;
        const id = rawSymbol(scope, selected);
        if (id === null) break;
        const proof = scope.tables.symbols[id];
        if (proof === undefined) return throwInvariant(invariant("An annotation name must retain its actual checked symbol."));
        const meaning = annotationMeaning(scope, parent);
        if (meaning === null) break;
        const target = selectedSymbolTarget(scope, proof.target, meaning);
        if (target === null) break;
        references.push({ occurrence: reference, meaning, target });
      }
    } else if (expressionKinds.includes(kind.replace(/^Kind/u, "")) && (!declarationName || shorthandRead) && !bindingName && !moduleExpression && !labelName
      && !numericAnnotationLiteral && !heritage) {
      const readPosition = component(scope, reference, null);
      if (readPosition === null || !admit(scope, "facts")) break;
      const answer = sourceType(scope, { kind: "expression", node });
      if (scope.meter.refusal !== null) break;
      if (answer === undefined) return throwInvariant(invariant("The checker returned no type at a position that has one."));
      failedSelection = answer.causes.length !== 0 && (kind === "KindPropertyAccessExpression" || kind === "KindElementAccessExpression"
        || kind === "KindCallExpression" || kind === "KindNewExpression")
        && scope.shape.isError(answer.type);
      const contextual = sourceType(scope, { kind: "contextual", node });
      if (scope.meter.refusal !== null) break;
      const tupleEvidence = contextualTupleEvidence(scope, node, parent, contextual);
      if (kind === "KindCallExpression" || kind === "KindNewExpression") {
        callContext = contextual;
        callContextTuple = tupleEvidence !== null && "Kind" in tupleEvidence ? tupleEvidence : null;
      }
      const tupleContext = tupleEvidence !== null && !("Kind" in tupleEvidence) ? tupleEvidence : null;
      if (scope.meter.refusal !== null) break;
      const tupleValue = (kind === "KindArrayLiteralExpression" || kind === "KindParenthesizedExpression")
        && answer.causes.length === 0 && scope.shape.isTuple(answer.type)
        ? tupleLiteralRead(scope, node, answer.type, parent) ?? (tupleContext === null
          ? authoredSpreadTupleUse(scope, node, answer.type, parent)
          : retainTupleLiteral(scope, node, tupleContext.expression, answer.type)) : null;
      if (scope.meter.refusal !== null) break;
      const declaredRead = isDeclaredTypeRead(scope, node, answer);
      const declarationSymbol = shorthandRead ? scope.checker.getResolvedSymbol(node) : declaredRead ? scope.checker.getSymbolAtLocation(node) : undefined;
      let sourceRead: TupleValueRead | null = null;
      let spreadView: ProjectedOperandUse | null = null;
      if (kind === "KindSpreadElement") {
        const views = scope.tables.tupleSpreadViews;
        if (views !== null && !admit(scope, "edges")) break;
        const tuples = views?.get(node);
        if (answer.causes.length === 0 && tuples !== undefined && (tuples.has(answer.type) || scope.shape.isUnion(answer.type))) {
          if (!admit(scope, "facts")) break;
          spreadView = { kind: "projected-operand", role: "spread-element-view", type: answer.type, occurrence: reference, tuples };
        } else sourceRead = valueTupleRead(scope, ast.as.AsSpreadElement(node)?.Expression, answer);
      } else if (kind === "KindCallExpression" && !failedSelection && scope.shape.isTuple(answer.type))
        sourceRead = callTupleRead(scope, node, answer.type);
      else if (tupleValue === null && answer.causes.length === 0 && scope.shape.isTuple(answer.type)
        && (kind === "KindAsExpression" || kind === "KindTypeAssertionExpression" || kind === "KindParenthesizedExpression"
          || kind === "KindConditionalExpression"))
        sourceRead = valueTupleRead(scope, unparenthesizedTupleValue(scope, node), answer);
      else if (declaredRead && declarationSymbol !== undefined && admit(scope, "edges"))
        sourceRead = symbolTypeRead(scope, answer.type, declarationSymbol, null);
      const authoredRead = sourceRead !== null && "Kind" in sourceRead ? sourceRead : null;
      const shapedRead = sourceRead !== null && !("Kind" in sourceRead) ? sourceRead : null;
      if (scope.meter.refusal !== null) break;
      let sharedRead: RawTypeId | null = null;
      let indexedCallee: MethodCalleeUse | null = null;
      if (kind === "KindPropertyAccessExpression" && declarationNameRoot === null && !failedSelection) {
        const selected = selectedMemberOf(scope, node, reference, answer);
        if (selected === null) break;
        if (selected === "checker-error") failedSelection = true;
        else {
          const sameRead = answer.causes.length === 0 && selected.sourceReadType === answer.type;
          const use = capturedMemberUse(scope, reference, selected, sameRead ? { position: readPosition, answer } : null);
          if (use === null) break;
          if (use.kind === "enum") {
            if (!admit(scope, "facts")) break;
            if (enumQualifiers === null && !admit(scope, "facts")) break;
            (enumQualifiers ??= new Set()).add(use.receiver.node);
          } else if (sameRead) sharedRead = use.read;
          memberUses.push(use);
        }
      } else if (kind === "KindElementAccessExpression" && declarationNameRoot === null && !failedSelection) {
        const acquired = scope.checker.acquireResolvedElementAccess(node, nativeCaptureAdmission(scope));
        if (acquired.kind === "refused") {
          if (acquired.stop !== scope.meter.refusal)
            return throwInvariant(invariant("An indexed access acquisition must retain its actual first refusal."));
          break;
        }
        if (acquired.kind === "complete") {
          const selected = acquired.value;
          if (selected.expression !== node)
            return throwInvariant(invariant("An indexed access acquisition must retain its actual expression."));
          const declaration = selected.selectedDeclaration;
          const ordinal = selected.selectedElementIndex;
          const tupleSlot = ordinal !== undefined && scope.shape.isTuple(selected.receiver.type);
          const index: SelectedIndexTarget | null = selected.accessMode !== "read" && !selected.optionalChain && tupleSlot
            ? { kind: "tuple", index: ordinal }
            : selected.sourceSymbol === undefined && !selected.optionalChain && declaration !== undefined
              && scope.checked.ast.kindName(declaration) === "KindIndexSignature" ? { kind: "declaration", declaration } : null;
          if (index !== null) {
            const sameRead = answer.causes.length === 0 && selected.sourceReadType === answer.type;
            const use = capturedIndexUse(scope, reference, selected, index, sameRead ? { position: readPosition, answer } : null);
            if (use === null) break;
            if (sameRead) sharedRead = use.read;
            memberUses.push(use);
          } else if (!tupleSlot && selected.property !== null && (declaration === undefined
            || scope.checked.ast.kindName(declaration) !== "KindEnumMember")) {
            const sameRead = answer.causes.length === 0 && selected.sourceReadType === answer.type;
            const use = capturedMemberUse(scope, reference, selected, sameRead ? { position: readPosition, answer } : null);
            if (use === null) break;
            if (use.kind === "enum") return throwInvariant(invariant("A named bracket selection retains its member result."));
            if (sameRead) sharedRead = use.read;
            memberUses.push(use);
          } else if (selected.callCallee && selected.sourceReadType === answer.type && answer.causes.length === 0)
            indexedCallee = methodCalleeUse(scope, selected);
        }
      }
      if (scope.meter.refusal !== null) break;
      const methodRead = kind === "KindCallExpression" && declarationNameRoot === null && answer.causes.length === 0
        ? methodCallRead(scope, node, answer.type) : null;
      const methodResult = preparedMethodResult(methodRead, answer.type);
      if (scope.meter.refusal !== null) break;
      let selectedPrimitive: SelectedPrimitive | undefined;
      if (scope.sourcePrimitiveFacts && (kind === "KindAsExpression" || kind === "KindTypeAssertionExpression")
        && answer.causes.length === 0 && (scope.shape.isNumberLike(answer.type) || scope.shape.isBigIntLike(answer.type))) {
        selectedPrimitive = sourcePrimitiveAt(scope, writtenAssertion(scope, node)?.Type, answer.type, undefined);
        if (scope.meter.refusal !== null) break;
      } else if (scope.sourcePrimitiveFacts && kind === "KindCallExpression" && declarationNameRoot === null && answer.causes.length === 0
        && !scope.shape.isTuple(answer.type) && methodResult === null) {
        preparedCall = methodRead?.call ?? acquireCallEvidence(scope, node);
        if (preparedCall === null) break;
        selectedPrimitive = primitiveCallResult(scope, preparedCall, answer);
        if (scope.meter.refusal !== null) break;
      }
      let readSource: OriginalTypeUse | null = kind === "KindThisKeyword" ? node : authoredRead;
      if (kind === "KindYieldExpression") {
        if (!admit(scope, "edges", 2)) break;
        const syntax = scope.syntaxOf(reference.node);
        if (syntax?.kind !== "YieldExpression")
          return throwInvariant(invariant("A yield capture must own its numbered syntax."));
        if (syntax.asteriskToken === null) {
          if (!admit(scope, "edges")) break;
          const captured = captureDirectYield(scope, node, reference, syntax, answer, source => { readSource = source; });
          if (captured === null || protocols === null && !admit(scope, "facts")) break;
          (protocols ??= []).push(captured);
        }
      }
      const construct = kind === "KindNewExpression" && declarationNameRoot === null && answer.causes.length === 0
        ? constructCallRead(scope, node, answer.type) : null;
      if (scope.meter.refusal !== null) break;
      const projectedConstruct = construct?.construction ?? null;
      const read = sharedRead ?? enqueueRawType(scope, answer, readPosition, readSource,
        projectedConstruct?.result ?? methodResult ?? indexedCallee ?? tupleValue ?? shapedRead ?? spreadView,
        kind === "KindNumericLiteral" || kind === "KindBigIntLiteral" ? node : null, false, selectedPrimitive);
      if (projectedConstruct !== null || kind === "KindCallExpression" && (selectedPrimitive !== undefined || methodResult !== null)) sharedCallResult = read;
      let contextualSource = tupleEvidence !== null && "Kind" in tupleEvidence ? tupleEvidence : null;
      if (tupleEvidence === null && scope.sourcePrimitiveFacts && parent !== undefined
        && contextual !== undefined && contextual.causes.length === 0 && (kind === "KindObjectLiteralExpression"
          || kind === "KindArrayLiteralExpression" && !scope.shape.isTuple(contextual.type)))
        contextualSource = contextualContainerAnnotation(scope, node, parent, contextual, kind);
      if (scope.meter.refusal !== null) break;
      const contextualType = contextual === undefined ? null
        : rawType(scope, () => contextual, component(scope, reference, null), contextualSource, tupleContext, null, true);
      if (contextual !== undefined && contextualType === null) break;
      const symbol = declaredRead || shorthandRead ? declarationSymbol : scope.checker.getSymbolAtLocation(node);
      const symbolId = symbol === undefined ? null : rawSymbol(scope, symbol);
      if (symbol !== undefined && symbolId === null) break;
      if (!admit(scope, "facts")) break;
      const guards = kind === "KindIdentifier" && symbol !== undefined && scope.guardTests?.has(symbol)
        ? reachingGuards(scope, node, symbol) : undefined;
      if (scope.meter.refusal !== null) break;
      if (kind === "KindBinaryExpression" && !retainGuardTest(scope, node, reference)) break;
      const objectMembers = kind === "KindObjectLiteralExpression" && contextualType !== null ? captureObjectMembers(scope, node, reference, parentId) : undefined;
      if (objectMembers === null) break;
      views.push({ node: reference, ...(objectMembers === undefined ? {} : { objectMembers }), ...(guards === undefined ? {} : { guards }), read: available(read), declared: available(null), contextual: available(contextualType), symbol: available(symbolId),
        inferredStorageAlias: null });
      if (kind === "KindAwaitExpression") {
        const captured = captureAwait(scope, node, reference, read, answer);
        if (captured === null || protocols === null && !admit(scope, "facts")) break;
        (protocols ??= []).push(captured);
      }
      if (parent !== undefined && parentId !== undefined && parentId !== null) {
        const parentKind = ast.kindName(parent);
        if (parentKind === "KindForOfStatement" || parentKind === "KindForInStatement") {
          if (!admit(scope, "edges")) break;
          const loop = ast.as.AsForInOrOfStatement(parent);
          if (loop?.Expression === node && loop.AwaitModifier === undefined) {
            const occurrence = { module, node: parentId };
            const captured = parentKind === "KindForInStatement"
              ? capturePropertyKeyIteration(scope, parent, node, occurrence, reference, read, answer.type)
              : captureSynchronousIteration(scope, parent, node, occurrence, reference, read, answer.type, authoredRead);
            if (captured === null || protocols === null && !admit(scope, "facts")) break;
            (protocols ??= []).push(captured);
          }
        }
      }
      if (kind === "KindIdentifier" && symbolId !== null) {
        const captured = scope.tables.symbols[symbolId];
        if (captured === undefined) return throwInvariant(invariant("A reference has no actual captured symbol target."));
        if (!admit(scope, "edges")) break capture;
        const target = selectedSymbolTarget(scope, captured.target, "value");
        if (target === null) break capture;
        const intrinsic = target.kind === "unavailable" && target.reason === "incomplete-association"
          ? scope.checker.getResolvedIntrinsicValueInfo(node) : undefined;
        if (intrinsic !== undefined && intrinsic.symbol !== symbol)
          return throwInvariant(invariant("An intrinsic value reference must retain the same actual checked symbol."));
        references.push({ occurrence: reference, meaning: "value", target: intrinsic === undefined ? target
          : { kind: "available", value: { kind: "intrinsic-value", intrinsic: intrinsic.kind } } });
      }
    }
    // An authored type annotation (the type child of its declaration): the type the checker gives that type node.
    let annotation: RawTypeId | null = null;
    if (heritage || kind !== "KindTemplateLiteralTypeSpan" && typeNodeKinds.includes(kind.replace(/^Kind/u, ""))) {
      let literal: LiteralTupleUse | null = null;
      if (kind === "KindTypeReference" && parent !== undefined && ast.isConstAssertion(parent) && writtenAssertion(scope, parent)?.Type === node) {
        if (!admit(scope, "edges")) break;
        literal = scope.tables.tupleLiteralReads?.get(parent) ?? null;
      }
      let implemented = false;
      if (heritage) {
        if (!admit(scope, "edges")) break;
        const clause = ast.as.AsHeritageClause(parent);
        if (clause === undefined) return throwInvariant(invariant("An authored heritage operand requires its actual clause."));
        implemented = ast.syntaxKindName(clause.Token) === "KindImplementsKeyword";
      }
      annotation = captureAuthoredAnnotation(scope, node, reference, undefined, literal, implemented);
      if (annotation === null || !admit(scope, "facts")) break;
      const parentRole = parent === undefined ? null : ast.kindName(parent);
      const owner = parentRole === "KindPropertySignature" ? ast.as.AsPropertySignatureDeclaration(parent)
        : parentRole === "KindPropertyDeclaration" ? ast.as.AsPropertyDeclaration(parent) : undefined;
      if (owner !== undefined && owner.Type === node && ast.kindName(owner.PostfixToken) === "KindQuestionToken") {
        if (parent === undefined || parentId === undefined || parentId === null) return throwInvariant(invariant("A property annotation needs its declaration."));
        const written = sourceType(scope, { kind: "annotation", node });
        const selected = sourceType(scope, { kind: "expression", node: parent });
        if (scope.meter.refusal !== null) break;
        if (written === undefined || selected === undefined) return throwInvariant(invariant("An optional property needs its checked declaration and annotation."));
        let storage = annotation;
        if (selected.type !== written.type || selected.causes.length !== 0) {
          const arm = written.causes.length === 0 && selected.causes.length === 0 ? optionalAnnotationArm(scope, selected.type, node, written.type) : null;
          if (scope.meter.refusal !== null) break;
          const captured = rawType(scope, () => selected, component(scope, { module, node: parentId }, null), null, arm);
          if (captured === null) break;
          storage = captured;
        }
        annotations.push({ node: reference.node, type: annotation, optionalPropertyStorage: storage });
      } else annotations.push({ node: reference.node, type: annotation });
    }
    let layoutSelector = false;
    if (kind === "KindArrowFunction" && scope.fieldSelectors !== null) {
      if (!admit(scope, "edges")) break;
      const body = ast.body(node);
      const id = body === undefined ? undefined : ownNodes.get(body);
      const selector = id === undefined ? undefined : scope.fieldSelectors.get(id);
      layoutSelector = selector?.expression.node === reference.node && selector.expression.module === reference.module;
    }
    if (callableKinds.includes(kind) && !layoutSelector) {
      const signature = scope.checker.getSignatureFromDeclaration(node);
      if (signature === undefined) return throwInvariant(invariant("The checker gave no signature for a callable declaration."));
      const advertised = rawSignature(scope, signature, reference, kind === "KindConstructSignature" || kind === "KindConstructor" ? "construct" : "call");
      if (advertised === null) break;
      captureFacts(scope);
      if (scope.meter.refusal !== null) break;
      const body = ast.body(node);
      const parameters = ast.parameters(node).flatMap(parameter => {
        const id = parameter === undefined ? undefined : ownNodes.get(parameter);
        return id === undefined ? [] : [{ module, node: id }];
      });
      const bodyReference = body === undefined ? undefined : ownNodes.get(body);
      let implementation: OverloadBody | null = null;
      const declaration = body === undefined && kind === "KindFunctionDeclaration" ? scope.syntaxOf(reference.node) : undefined;
      if (declaration?.kind === "FunctionDeclaration" && !declaration.flags.includes("Ambient")
        && declaration.modifiers?.nodes.some(modifier => modifier.kind === "DeclareKeyword") !== true) {
        if (!admit(scope, "edges")) break;
        const name = ast.name(node);
        const symbol = name === undefined ? undefined : scope.checker.getSymbolAtLocation(name);
        if (symbol !== undefined) {
          let admitted = implementedOverloads?.get(symbol);
          if (admitted === undefined) {
            admitted = captureOverloadBody(scope, symbol);
            if (scope.meter.refusal !== null || !admit(scope, "facts")) break;
            (implementedOverloads ??= new Map()).set(symbol, admitted);
            if (admitted !== null) {
              if (!admit(scope, "facts")) break;
              callableFamilies.push(admitted.family);
            }
          }
          if (admitted !== null && admitted.container === parent) implementation = admitted;
        }
      }
      let reachesEnd: boolean | null = null;
      if (body !== undefined && bodyReference !== undefined && ast.kindName(body) === "KindBlock") {
        const end = scope.checker.acquireCallableEnd(node, body, nativeCaptureAdmission(scope));
        if (end.kind === "refused") {
          if (end.stop !== scope.meter.refusal) return throwInvariant(invariant("Callable end acquisition must preserve its first capture refusal."));
          break;
        }
        if (end.kind === "complete") reachesEnd = end.value;
      }
      if (!admit(scope, "facts")) break;
      associations.push({
        declaration: reference, advertised: [advertised],
        reachesEnd,
        body: bodyReference === undefined ? implementation?.body ?? notProvided() : available({ module, node: bodyReference }),
        classParameters: available([]), advertisedParameters: [{ signature: advertised, parameters: available(parameters) }],
        bodyParameters: bodyReference === undefined ? implementation?.parameters ?? notProvided() : available(parameters), captures: available([]),
      });
    }
    captureFacts(scope);
    if (scope.meter.refusal !== null) break;
    if (kind === "KindTypeOperator" && annotation !== null) {
      if (!admit(scope, "edges")) break;
      const operator = scope.syntaxOf(reference.node);
      if (operator?.kind === "TypeOperator" && operator.operator === "ReadonlyKeyword" && operator.type.kind === "ArrayType") {
        if (!admit(scope, "edges")) break;
        const form = scope.tables.types[annotation]?.form;
        if (form?.kind === "available" && (form.value.kind === "declared" || form.value.kind === "merged-interface-dependency")
          && form.value.nativeArrayReadonly === false) {
          if (!admit(scope, "facts")) break;
          const code = hostDiagnosticCode("TSONIC_READONLY_ARRAY_DECLARATION_REQUIRED");
          return { kind: "refused", diagnostics: captureRefusal({
            code: { kind: "host", name: code, rendered: code }, source: "front", severity: "error",
            site: { kind: "source", origin: operator.origin },
            message: "A readonly array annotation requires a readonly array declaration in the selected libraries.",
            evidence: [], arguments: [], related: [], fix: null,
          }, checkerDiagnostics) };
        }
      }
    }
    const invalidSelector = failedSelection ? scope.fieldSelectors?.get(reference.node) : undefined;
    if (invalidSelector !== undefined) {
      unavailableLayoutSelector(scope, invalidSelector);
      break;
    }
    if ((kind === "KindCallExpression" || kind === "KindNewExpression") && declarationNameRoot === null && !failedSelection) {
      const call = captureCall(scope, node, reference, callContext, callContextTuple, preparedCall, sharedCallResult);
      if (call === null) break;
      if (call !== "argument-placement") calls.push(call);
    }
  }
  if (scope.invalidLayout !== null) return { kind: "refused", diagnostics: captureRefusal(scope.invalidLayout, checkerDiagnostics) };
  if (scope.meter.refusal === null && (scope.fieldSelectors?.size ?? 0) !== 0)
    return throwInvariant(invariant("Every captured field selector completes its actual property selection."));
  const core: RawCoreCapture[] = [];
  const providerDeclarations: RawProviderDeclaration[] = [];
  const dataLayouts: RawDataLayout[] = [];
  let unmarked: RawFact<RawMarkers> | null = null;
  let nextAnnotation = 0;
  const recordStorage = !scope.emptyApplicationProviders && scope.closedCheckerExtensions && input.origin.kind === "snapshot";
  for (const [node, id] of ownNodes) {
    if (own.numbering.excluded?.has(node) === true) continue;
    if (!admit(scope, "facts")) break;
    const reference = { module, node: id };
    const kind = ast.kindName(node);
    if (kind === "KindInterfaceDeclaration" && !captureDeclaredInterfaceGroup(scope, node)) break;
    const provider = providerDeclaration(scope, node, reference);
    if (provider === null) break;
    if (provider !== undefined) {
      providerDeclarations.push(provider);
    }
    const markers = capturedMarkers(scope, node, id);
    if (markers === null) break;
    const callCore = kind === "KindCallExpression" || kind === "KindNewExpression" ? scope.callCore.get(id) : undefined;
    let application = callCore === "base-initialization" ? undefined : callCore;
    if (application !== "ordinary" && application?.role === "overload") {
      if (!admit(scope, "edges")) break;
      const { declaration } = application;
      const family = implementedOverloads?.get(application.symbol)?.family;
      application = undefined;
      if (family !== undefined) {
        for (let index = 0; index < family.headers.length; index += 1) {
          if (!admit(scope, "edges")) break;
          if (family.headers[index]?.node === declaration) {
            application = "ordinary";
            break;
          }
        }
        if (scope.meter.refusal !== null) break;
      }
    }
    const noObservation = kind !== "KindCallExpression" || callCore === "base-initialization"
      || application !== "ordinary" && application?.role === "layout-construction"
      || application !== "ordinary" && application?.role === "argument-placement"
      || scope.closedApplicationRoles && application !== undefined && (application === "ordinary" || application.role !== "layout-query")
      || scope.emptyObservationInventory;
    const annotation = recordStorage ? annotations[nextAnnotation] : undefined;
    if (annotation?.node === id) nextAnnotation += 1;
    const ownRepresentation = recordStorage && sourceStorageRepresentation(scope, kind, id, annotation?.node === id ? annotation.type : null);
    if (scope.meter.refusal !== null) break;
    let markerCapture: RawFact<RawMarkers>;
    if (markers !== undefined) markerCapture = available(markers);
    else if (!scope.emptyApplicationProviders && !ownRepresentation && application !== "ordinary") markerCapture = notProvided();
    else {
      if (unmarked === null) {
        if (!scope.emptyApplicationProviders && !admit(scope, "facts", 3)) break;
        unmarked = available({ struct: null, field: null, defaultValue: null, jsString: false, application: available(null) });
      }
      markerCapture = unmarked;
    }
    const captured = coreFacts(reference, scope, noObservation, provider !== undefined ? available(provider)
      : scope.emptyApplicationProviders || ownRepresentation || application === "ordinary" ? available(null) : notProvided(), markerCapture);
    const pointerType = scope.registeredPointerTypes && kind === "KindTypeReference" ? capturedPointerType(scope, node) : undefined;
    if (pointerType === null) break;
    const base = pointerType === undefined ? captured : { ...captured, pointerType };
    const row = provider !== undefined || application === "ordinary" ? base
      : application?.role === "provider" ? { ...base, provider: available(application.receipt),
          safety: application.safety === undefined ? base.safety : available(application.safety) }
        : application?.role === "target-default" ? { ...base, provider: available(application.provider) }
          : application?.role === "pointer-operation" ? { ...base, pointerOperation: available(application.capture) } : base;
    if (input.platformLayouts !== null && kind === "KindVariableDeclaration" && provider !== undefined &&
      provider.identity.memberId === null && provider.identity.signatureId === null) {
      if (!admit(scope, "edges")) break;
      const selected = input.platformLayouts.get(provider.identity.exportId);
      if (selected !== undefined) {
        if (!admit(scope, "facts", 2)) break;
        const dataLayout = rawDataLayoutId(dataLayouts.length);
        dataLayouts.push({ id: dataLayout, identity: provider.identity, fingerprint: selected.fingerprint,
          byteOrder: selected.byteOrder, addressWidth: selected.addressWidth });
        core.push({ ...row, metadata: available({ kind: "data-layout", occurrence: reference, dataLayout }) });
        continue;
      }
    }
    const passing = kind === "KindParameter" ? declarationPassing(scope, node) : undefined;
    core.push(application !== undefined && application !== "ordinary"
      ? application.role === "layout-construction" || application.role === "layout-query"
        ? { ...row, provider: application.provider === undefined ? row.provider : available(application.provider),
          ...(application.role === "layout-construction" ? { metadata: available(application.capture) } : { layoutQuery: available(application.capture) }) }
        : application.role === "argument-placement" ? { ...row, argumentPassing: available(application.passing) } : row
      : passing === undefined ? row : { ...row, argumentPassing: available(passing) });
  }
  const exports: RawModuleExport[] = [];
  const moduleSymbol = scope.meter.refusal === null ? scope.checker.getSymbolAtLocation(file) : undefined;
  exported: for (const exported of moduleSymbol === undefined ? [] : scope.checker.getExportsOfModule(moduleSymbol)) {
    let declarations: [RawNodeRef, ...RawNodeRef[]] | null = null;
    for (const declaration of scope.checker.getSymbolDeclarations(exported.symbol)) {
      const target = declaration === undefined ? null : referenceTo(scope, program, declaration);
      if (scope.meter.refusal !== null) break exported;
      if (target === null) continue;
      if (!admit(scope, "edges")) break exported;
      if (declarations === null) declarations = [target];
      else declarations.push(target);
    }
    if (declarations === null) continue;
    let typeOnlyStar: RawNodeRef | null = null;
    if (exported.typeOnlyStar !== null) {
      if (!admit(scope, "edges")) break;
      typeOnlyStar = referenceTo(scope, program, exported.typeOnlyStar);
      if (scope.meter.refusal !== null) break;
      if (typeOnlyStar === null)
        return throwInvariant(invariant("A type-only export star must retain its actual admitted syntax occurrence."));
    }
    exports.push({ name: exported.name, declarations, typeOnlyStar });
  }
  // A capture that met a limit returns its refusal and nothing of what it read.
  if (scope.meter.refusal !== null) return { kind: "refused", diagnostics: captureRefusal(scope.meter.refusal, checkerDiagnostics) };
  const diagnosticCoverage = captureDiagnosticCoverage(scope, checkerDiagnostics, annotations, views);
  if (diagnosticCoverage === null) return { kind: "refused", diagnostics: captureRefusal(scope.meter.refusal
    ?? throwInvariant(invariant("Backing evidence capture must retain its first resource refusal.")), checkerDiagnostics) };
  let providerDeclarationModel: RawModule["providerDeclarationModel"] = null;
  if (input.origin.kind === "session-document" && input.origin.document.artifact === "canonical-export-owner") {
    if (!admit(scope, "edges")) return { kind: "refused", diagnostics: captureRefusal(scope.meter.refusal
      ?? throwInvariant(invariant("Provider model admission must retain its first resource refusal.")), checkerDiagnostics) };
    const model = input.providerModel;
    if (model === null) return throwInvariant(invariant("A canonical provider document must retain its actual admitted model."));
    const projected = projectProviderModel({ admit: kind => admit(scope, kind), literals: deps.literalCapture }, input.origin.document, model, tree.origin);
    if (projected.kind === "refused") return { kind: "refused", diagnostics: captureRefusal(projected.diagnostic ?? scope.meter.refusal
      ?? throwInvariant(invariant("Provider model projection must retain its first resource refusal.")), checkerDiagnostics) };
    providerDeclarationModel = projected.module;
  }
  if (scope.tables.interfaceDescriptions.size !== 0 || scope.tables.classDescriptions !== null) {
    const retained = scope.tables.interfaceDescriptions.size + (scope.tables.classDescriptions?.size ?? 0)
      + (interfaceCapture.descriptions === null ? 1 : 0);
    if (!admit(scope, "facts", retained)) return { kind: "refused", diagnostics: captureRefusal(scope.meter.refusal
      ?? throwInvariant(invariant("Retaining complete member descriptions must preserve its actual first refusal.")), checkerDiagnostics) };
    const descriptions = interfaceCapture.descriptions ??= new Set();
    for (const target of scope.tables.interfaceDescriptions.keys()) descriptions.add(target);
    for (const target of scope.tables.classDescriptions?.keys() ?? []) descriptions.add(target);
  }
  const lexical = scope.tables.lexicalTypeSources;
  if (lexical !== null && !admit(scope, "facts", 1 + lexical.size))
    return { kind: "refused", diagnostics: captureRefusal(scope.meter.refusal
      ?? throwInvariant(invariant("Lexical source retention must keep the original navigation refusal.")), checkerDiagnostics) };
  const raw: RawModule = {
    module, tree,
    types: { types: scope.tables.types, components: scope.tables.components, signatures: scope.tables.signatures, members: scope.tables.members,
      symbols: scope.tables.symbols, candidates: scope.tables.candidates, dataLayouts, memoryDescriptors: scope.tables.memoryDescriptors,
      interfaceGroups: scope.tables.interfaceGroups.rows, interfaceDescriptions: [...scope.tables.interfaceDescriptions.values()],
      classDescriptions: [...(scope.tables.classDescriptions?.values() ?? [])], lexicalTypeSources: lexical === null ? [] : [...lexical] },
    annotations, checkerViews: views, calls, callableAssociations: associations, callableFamilies,
    providerDeclarations, providerDeclarationModel, references, links, exports, bindings,
    heritage: [], constructors: [], enums, propertyNames, memberUses, protocols: protocols ?? [], storage: scope.storage, core,
    checkerDiagnostics, diagnosticCoverage,
  };
  return { kind: "ok", value: raw, diagnostics: checkerDiagnostics };
}

export function captureRawModules(deps: CaptureDeps, program: CheckedProgram, modules: readonly ModuleId[]): Result<readonly RawModule[]> {
  const prepared: RawModule[] = [];
  let soleDiagnostics: readonly Diagnostic[] = [];
  let combined: Diagnostic[] | null = null;
  const interfaceCapture: InterfaceCaptureSession = { descriptions: null, declarations: null, applications: null, groups: null };
  for (const module of modules) {
    const captured = captureRawModule(deps, program, module, interfaceCapture);
    if (captured.kind === "refused") return captured;
    prepared.push(captured.value);
    if (captured.diagnostics.length === 0) continue;
    if (soleDiagnostics.length === 0) soleDiagnostics = captured.diagnostics;
    else {
      const output = combined ??= [...soleDiagnostics];
      for (const diagnostic of captured.diagnostics) output.push(diagnostic);
    }
  }
  return { kind: "ok", value: prepared, diagnostics: combined ?? soleDiagnostics };
}

function captureRefusal(refusal: Diagnostic, earned: readonly Diagnostic[]): readonly [Diagnostic, ...Diagnostic[]] {
  const first = earned[0];
  if (first === undefined) return [refusal];
  const diagnostics: [Diagnostic, ...Diagnostic[]] = [first];
  for (let index = 1; index < earned.length; index += 1) {
    diagnostics.push(earned[index] ?? throwInvariant(invariant("An earned checker diagnostic cannot disappear from its capture.")));
  }
  diagnostics.push(refusal);
  return diagnostics;
}

/** The tree's kinds, for the one check of lowering (re-exported so lowering and capture name one source). */
export type CapturedTree = Hir.SourceFile<Hir.SyntaxPhase>;
