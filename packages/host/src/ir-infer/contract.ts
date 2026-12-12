import type { BodyId, CandidateListId, DefId, GroupId, ItemNodeRef, LocalRef, NodeId, NodeRef, Origin, SigId, TyId } from "../ids/contract.js";
import type { Diagnostic, ErrorValue, Result, UnitDiagnostic, UnitRef, UnitRequest, UnitResult } from "../diag/contract.js";
import type { CheckFailure, HandleActivation, MemberTypeAccess, NativeArgumentPassing, NativeArrayCarrier, NativeArrayConstruction, NativeArrayExtent, NativeCarrierHolding, NativeResultLocation, ReceiverAccess, SelectedFloatingArithmeticFacts, SelectedHandleActivation, SourceObjectField, SourceObjectFieldPresence, TypePublicationStop, TypePublicationWork } from "../ir-types/contract.js";
import type { NativeIntegerDivisionLaw, NativeIntegerTransfer, NativeOverflowLaw, NativeShiftCountLaw, NativeSumInjection, SelectedIntegerFlowFacts, SelectedLiteralGeometryFacts, SelectedStringExtentFacts } from "../ir-types/contract.js";
import type { IteratorCallRole, IteratorReadRole, NativeBinaryFloatPrimitive, NativeFloatingArithmeticLaw, NativeFloatingOperation, NativeFloatingWidening } from "../ir-types/contract.js";
import type { BindingScope, BindingVector, BodyInstance, ClassDispatchRole, LiteralValue, MemberInventory, MemberInventoryRequest, MemberKey, MemberOrigin, MemberStorageSelection, MemberTypeRequest, MemberTypes, NativeIntegerPrimitive, NativePrimitive, PassingMode, ReferenceArgumentView, Signature, SignatureRequest, TypeComponent, TypeEvidence, TypeProductionRequest, TypeTerm } from "../ir-types/contract.js";
import type { CapturedFact, CheckedCatchClassView, CheckedClassQualifier, CheckedClassStaticField, CheckedClassTest, CheckedNumericBase, HirAuthoredOffers, HirBinaryOperator, HirCallableEndpoint, HirCallableFamily, HirCallableFamilyMember, HirCandidate, HirConstructSelection, HirCoreCapture, HirIteration, HirIteratorCall, HirUnaryOperator, HirNode, ReferenceArgumentRequest } from "../ir-hir/contract.js";
import type { Step } from "../step/contract.js";
import type { HirExecutionSuspension } from "../ir-hir/contract.js";
import type { HirIteratorRead } from "../ir-hir/contract.js";

export type InferredPart =
  | { readonly kind: "return" | "yield" | "variable" | "field" }
  | { readonly kind: "enum-member-value" }
  | { readonly kind: "parameter-initializer"; readonly index: number };

export interface InferredSignaturePart {
  readonly definition: DefId;
  readonly part: InferredPart;
}

export type InferredPartsOf = (definition: DefId, declaration: HirNode) => readonly InferredSignaturePart[];
export type InferredPartKey = (part: InferredSignaturePart) => string;

export interface InferredPartType {
  readonly part: InferredSignaturePart;
  readonly type: TyId;
  readonly error: ErrorValue | null;
  readonly origin: UnitRef;
}

export interface InferredPartRequest {
  readonly kind: "inferred-part";
  readonly part: InferredSignaturePart;
}

export type SignaturePlacement =
  | { readonly kind: "endpoint"; readonly request: SignatureRequest; readonly parts: readonly InferredPartType[] }
  | { readonly kind: "callable-body"; readonly instance: BodyInstance; readonly parts: readonly InferredPartType[];
      readonly contextual: readonly ContextualFormalSlot[] }
  | { readonly kind: "execution-body"; readonly instance: BodyInstance; readonly completion: TyId; readonly error: ErrorValue | null };

export interface PlacedSignature {
  readonly request: SignatureRequest | null;
  readonly signature: Signature;
}

export type NativeMethodOf = (occurrence: NodeRef) => PlacedSignature | null;

export type InferenceVariable = { readonly id: number; readonly occurrence: NodeRef } & (
  | { readonly kind: "signature"; readonly signature: InferredSignaturePart }
  | { readonly kind: "local"; readonly local: LocalRef | null }
  | { readonly kind: "binder"; readonly application: NodeRef; readonly candidate: number;
      readonly family: "class" | "method" | "captured"; readonly parameter: DefId }
  | { readonly kind: "literal"; readonly value: LiteralValue }
);

export type FlowRole = "initialization" | "assignment" | "argument" | "return" | "receiver" | "yield" | "member-write" | "selection";
export type MemberAccessRole = MemberTypeAccess | "call";
export type ProtocolKind = "iterate" | "await" | "yield" | "delegate" | "dispose" | "spread" | "argument-passing" | "pointer";
export type RuleIdentity = "embed" | "domain-fit" | "memory-equivalent" | "member" | "index"
  | "construct-literal" | "candidate" | "operator" | "literal-fit" | "protocol" | "refinement" | "library" | "core" | "closure";

export interface EqualityConstraint {
  readonly kind: "eq";
  readonly occurrence: NodeRef;
  readonly sourceView: "direct" | "optional-present" | "scalar-equality" | "destination-literal";
  readonly left: TyId;
  readonly right: TyId;
}

export interface FlowConstraint {
  readonly kind: "flow";
  readonly occurrence: NodeRef;
  readonly from: TyId;
  readonly to: TyId;
  readonly role: FlowRole;
  readonly bindings: BindingVector;
}

export interface LiteralConstraint {
  readonly kind: "literal";
  readonly occurrence: NodeRef;
  readonly value: LiteralValue;
  readonly destination: TyId;
}

export interface OperatorConstraintInputs {
  readonly kind: "op";
  readonly occurrence: NodeRef;
  readonly operands: readonly TyId[];
  readonly result: TyId;
}

export interface WrittenOperatorConstraint extends OperatorConstraintInputs {
  readonly operator: HirUnaryOperator | HirBinaryOperator;
  readonly permissionScope: NodeRef | null;
}

export interface ExtentConstraint extends OperatorConstraintInputs {
  readonly operator: "array-extent" | "string-extent";
  readonly declaration: ItemNodeRef;
  readonly chain: PropertyChainRole;
  readonly permissionScope: null;
}

export interface StringSearchConstraint extends OperatorConstraintInputs {
  readonly operator: "string-search";
  readonly declaration: ItemNodeRef;
  readonly permissionScope: null;
}

export interface ExpressionOperatorConstraint extends OperatorConstraintInputs {
  readonly operator: "coalesce" | "interpolate";
  readonly permissionScope: null;
}

export interface ConditionalConstraint extends OperatorConstraintInputs {
  readonly operator: "conditional";
  readonly checkedResult: TyId | null;
  readonly permissionScope: null;
}

export type OperatorConstraint = WrittenOperatorConstraint | ExtentConstraint | StringSearchConstraint | ExpressionOperatorConstraint | ConditionalConstraint;

export type PropertyChainRole = "ordinary" | "segment" | "guard" | "result" | "guarded-result";

export interface MemberConstraint {
  readonly kind: "member";
  readonly inferredField?: InferredPartType;
  readonly occurrence: NodeRef;
  readonly receiver: TyId;
  readonly key: MemberKey;
  readonly access: MemberAccessRole;
  readonly chain: PropertyChainRole;
  readonly result: TyId;
  readonly origins: readonly MemberOrigin[];
  readonly bindings: BindingVector;
}

export interface IndexConstraint {
  readonly kind: "index";
  readonly occurrence: NodeRef;
  readonly receiver: TyId;
  readonly key: TyId;
  readonly access: MemberTypeAccess;
  readonly result: TyId;
  readonly bindings: BindingVector;
}

export interface ApplicationArgument {
  readonly inferredNumber?: TyId;
  readonly placement?: NativeArgumentPassing;
  readonly occurrence: NodeRef;
  readonly kind: "value" | "spread";
  readonly type: TyId;
  readonly tuple: readonly TyId[] | null;
  readonly closure: ApplicationClosure | null;
  readonly flowTarget: TyId | null;
}

export interface ContextualFormalSlot {
  readonly position: number;
  readonly declaration: ItemNodeRef;
  readonly local: LocalRef;
  readonly type: TyId;
}

export interface ApplicationClosure {
  readonly body: BodyId;
  readonly captureFree: boolean;
  readonly formals: readonly (ContextualFormalSlot & { readonly binding: CallbackInputBinding | null })[];
}

export interface CallbackInputBinding {
  readonly parameter: DefId;
  readonly type: TyId;
  readonly arguments: readonly number[];
}

export interface ApplicationReceiver {
  readonly occurrence: NodeRef;
  readonly type: TyId;
}

export interface ApplicationConstraintData {
  readonly captured: HirCoreCapture;
  readonly valueOperand?: NodeId;
  readonly permissionScope: NodeRef | null;
  readonly callee: TyId;
  readonly receiver: ApplicationReceiver | null;
  readonly typeArguments: readonly TyId[];
  readonly arguments: readonly ApplicationArgument[];
  readonly candidates: CandidateListId;
  readonly result: TyId;
}

export interface CallConstraint {
  readonly kind: "call";
  readonly occurrence: NodeRef;
  readonly application: ApplicationConstraintData;
}

export interface ConstructConstraint {
  readonly kind: "construct";
  readonly occurrence: NodeRef;
  readonly application: ApplicationConstraintData;
}

interface ConstructionSelection {
  readonly selection: HirConstructSelection;
  readonly appliedSignature: SigId;
}

interface CheckedBaseInitialization {
  readonly kind: "base-initialization";
  readonly completion: TyId;
}

export interface CheckedConstruction extends ConstructionSelection {
  readonly action: { readonly kind: "allocation" } | CheckedBaseInitialization;
}

export type ConstructionExecution =
  | { readonly kind: "allocation"; readonly failure: CheckFailure }
  | CheckedBaseInitialization;

export interface ClassHeritageRequest {
  readonly instance: TyId;
  readonly declaration: DefId;
  readonly bindings: BindingVector;
}

export interface ClassInterfaceRequest extends ClassHeritageRequest {
  readonly destination: TyId;
}

interface ClassHeritageOwner {
  readonly instance: TyId;
  readonly declaration: ItemNodeRef;
}

export type ClassInterface = ClassHeritageOwner & (
  | { readonly kind: "not-declared" }
  | { readonly kind: "interface"; readonly clause: NodeId; readonly operand: NodeId;
      readonly destination: TyId }
  | { readonly kind: "unavailable"; readonly clause: NodeId; readonly operand: NodeId;
      readonly fact: Extract<CapturedFact<TyId>, { readonly kind: "unavailable" }> }
);

export type NominalViewRequest = {
  readonly occurrence: NodeRef;
  readonly source: TyId;
  readonly destination: TyId;
} & (
  | { readonly kind: "argument"; readonly argument: NodeRef; readonly authored: number; readonly signature: SigId; readonly parameter: number }
  | { readonly kind: "flow"; readonly constraint: FlowConstraint }
);

export type NominalViewStatus = "selected" | "incompatible" | "unavailable";
export type NominalViewAnswer = NominalViewRequest | Exclude<NominalViewStatus, "selected">;

export type NominalSelection<Value> = Result<Value> | {
  readonly kind: "nominal-reference-view";
  readonly request: NominalViewRequest;
  readonly resume: (answer: NominalViewAnswer) => NominalSelection<Value>;
};

export interface AppliedClassBase extends ClassHeritageOwner {
  readonly kind: "base";
  readonly clause: NodeId;
  readonly operand: NodeId;
  readonly base: TyId;
}

export interface ClassDispatchSlot {
  readonly inventory: MemberInventory;
  readonly member: number;
  readonly declaringInstance: TyId;
  readonly endpoint: HirCallableEndpoint;
  readonly placement: PlacedSignature;
  readonly scope: BindingScope;
}

export type ClassDispatchRelation =
  | { readonly kind: "class"; readonly heritage: readonly AppliedClassBase[] }
  | { readonly kind: "interface"; readonly heritage: readonly AppliedClassBase[];
      readonly selection: Extract<ClassInterface, { readonly kind: "interface" }> };

export interface ClassDispatchCorrespondenceInput {
  readonly context: RuleContext;
  readonly role: ClassDispatchRole;
  readonly reached: TyId;
  readonly relation: ClassDispatchRelation;
  readonly advertised: ClassDispatchSlot;
  readonly implementation: ClassDispatchSlot;
}

export interface ClassDispatchCorrespondence {
  readonly reached: TyId;
  readonly advertised: PlacedSignature;
  readonly implementation: PlacedSignature;
  readonly body: BodyInstance;
}

export type ClassHeritage = AppliedClassBase | (ClassHeritageOwner & (
  | { readonly kind: "root" }
  | { readonly kind: "unavailable"; readonly clause: NodeId; readonly operand: NodeId;
      readonly fact: Extract<CapturedFact<TyId>, { readonly kind: "unavailable" }> }
));

export interface InheritedConstructorStep {
  readonly heritage: AppliedClassBase;
  readonly bindings: BindingVector;
}

interface ConstructionLexicalTarget {
  readonly instance: TyId;
  readonly receiver: TyId;
  readonly owner: ItemNodeRef;
  readonly bindings: BindingVector;
  readonly inherited: readonly InheritedConstructorStep[];
}

export type ConstructionTarget = ConstructionLexicalTarget & (
  | { readonly kind: "implicit" }
  | { readonly kind: "declared" | "native"; readonly endpoint: HirCallableEndpoint;
      readonly request: SignatureRequest; readonly signature: Signature }
);

export type ConstructorInvocation = ConstructionLexicalTarget & (
  | { readonly kind: "implicit" }
  | { readonly kind: "declared"; readonly endpoint: HirCallableEndpoint;
      readonly ordinal: number; readonly signature: SigId; readonly parameters: readonly ParameterMapping[] }
);

export interface ClassConstructionDecision extends ConstructionSelection {
  readonly target: ConstructorInvocation;
  readonly execution: ConstructionExecution;
  readonly derivedFieldInitialization: "before-base" | "after-base";
}

export interface ConstructionEvidence extends CheckedConstruction {
  readonly target: ConstructionTarget;
}

export type ConstructionOf = (occurrence: NodeRef) => ConstructionEvidence | null;

export type ObjectInitializationSlot =
  | { readonly kind: "field"; readonly declaration: DefId }
  | { readonly kind: "property"; readonly name: string };

export type ObjectFieldDestination = ObjectInitializationSlot & { readonly storage: TyId };

export type ObjectFieldStorage<Marker> = ObjectFieldDestination
  | { readonly kind: "protected"; readonly marker: Marker } | { readonly kind: "unavailable" };

export type LiteralPart =
  | { readonly kind: "property-spread"; readonly occurrence: NodeRef; readonly type: TyId; readonly keys: readonly string[] }
  | { readonly kind: "element"; readonly occurrence: NodeRef; readonly type: TyId }
  | { readonly kind: "property"; readonly occurrence: NodeRef; readonly key: MemberKey; readonly type: TyId;
      readonly destination: ObjectFieldDestination | null }
  | { readonly kind: "spread"; readonly occurrence: NodeRef; readonly type: TyId };

export interface LiteralConstructionConstraint {
  readonly kind: "construct-literal";
  readonly occurrence: NodeRef;
  readonly construction: "object" | "structural" | "instance" | "array";
  readonly parts: readonly LiteralPart[];
  readonly destination: TyId | null;
  readonly result: TyId;
  readonly inferredResult: TyId | null;
}

export interface ProtocolConstraint {
  readonly kind: "protocol";
  readonly occurrence: NodeRef;
  readonly protocol: ProtocolKind;
  readonly asynchronous: boolean;
  readonly subject: TyId | null;
  readonly operands: readonly TyId[];
  readonly result: TyId;
  readonly bindings: BindingVector;
}

export interface RefinementConstraint {
  readonly kind: "refine";
  readonly occurrence: NodeRef;
  readonly source: TyId;
  readonly checked: TyId;
  readonly result: TyId;
}

// Where the storage of a captured binding comes from in the body that creates the closure: a binding of that body's own,
// one of its parameters with the passing mode of the declaration, or one of its own captures with the logical capture its
// row states. A by-reference parameter and a captured location denote storage that exists outside the body.
export type CaptureSource =
  | { readonly kind: "binding" }
  | { readonly kind: "parameter"; readonly passing: PassingMode }
  | { readonly kind: "capture"; readonly capture: LogicalCapture };

export interface CaptureModeEvidence {
  readonly local: LocalRef;
  readonly reassignable: boolean;
  readonly incoming: CaptureSource;
}

export interface ClosureCapture extends CaptureModeEvidence {
  readonly type: TyId;
}

export interface ClosureConstraint {
  readonly kind: "closure";
  readonly occurrence: NodeRef;
  readonly created: BodyId;
  readonly callable: TyId;
  readonly completion: TyId;
  readonly captures: readonly ClosureCapture[];
  readonly result: TyId;
  readonly bindings: BindingVector;
}

export type DefaultRule = "signature-producers" | "local-producers" | "binder-declared-default" | "literal-native-default" | "refuse-unseeded";

export interface DefaultConstraint {
  readonly kind: "default";
  readonly occurrence: NodeRef;
  readonly variable: number;
  readonly rule: DefaultRule;
  readonly type: TyId | null;
}

export type Constraint = EqualityConstraint | FlowConstraint | LiteralConstraint | OperatorConstraint
  | MemberConstraint | IndexConstraint | CallConstraint | ConstructConstraint | LiteralConstructionConstraint
  | ProtocolConstraint | RefinementConstraint | DefaultConstraint | ClosureConstraint;

export interface CandidateEndpoints {
  readonly advertised: HirCallableEndpoint;
  readonly advertisedSignature: SigId;
  readonly api: HirCallableEndpoint;
  readonly apiSignature: SigId;
}

export interface InferenceCandidate extends HirCandidate {
  readonly endpoints: CapturedFact<CandidateEndpoints>;
}

export interface InferenceCandidateList {
  readonly id: CandidateListId;
  readonly candidates: readonly InferenceCandidate[];
}

export interface ConstraintSet {
  readonly group: GroupId;
  readonly body: BodyId;
  readonly variables: readonly InferenceVariable[];
  readonly candidates: readonly InferenceCandidateList[];
  readonly evidence: readonly InferenceValue[];
  readonly captures: readonly ClosureCapture[];
  readonly constraints: readonly Constraint[];
}

export interface ConstraintRef {
  readonly body: BodyId;
  readonly index: number;
}

export type ContributionRole =
  | { readonly kind: "equality"; readonly direction: "left-to-right" | "right-to-left" }
  | { readonly kind: "flow" }
  | { readonly kind: "selection" }
  | { readonly kind: "argument-flow"; readonly argument: number; readonly component: number }
  | { readonly kind: "receiver-flow" }
  | { readonly kind: "context-flow"; readonly argument: number; readonly parameter: number }
  | { readonly kind: "closure-result-flow"; readonly argument: number; readonly result: number }
  | { readonly kind: "application-result" }
  | { readonly kind: "member" | "index" | "operator" | "literal" | "protocol" | "refinement" | "default" }
  | { readonly kind: "construction" };

export interface ContributionKey {
  readonly node: NodeRef;
  readonly candidate: number | null;
  readonly role: ContributionRole;
}

export interface AtomicContribution {
  readonly key: ContributionKey;
  readonly reads: readonly number[];
  readonly bounds: readonly number[];
  readonly constraint: ConstraintRef;
}

export interface InferenceGroup {
  readonly id: GroupId;
  readonly bodies: readonly BodyId[];
  readonly signatures: readonly InferredSignaturePart[];
}

export interface RuleContext {
  readonly occurrence: NodeRef;
  readonly origin: Origin;
  readonly bindings: BindingVector;
}

export interface EmbedInput {
  readonly context: RuleContext;
  readonly from: TypeEvidence;
  readonly to: TypeEvidence;
  readonly role: FlowRole;
}

export interface DomainFitInput {
  readonly context: RuleContext;
  readonly value: TypeEvidence;
  readonly domain: TypeEvidence;
}

export interface MemoryEquivalentInput {
  readonly context: RuleContext;
  readonly left: TypeEvidence;
  readonly right: TypeEvidence;
}

export interface MemberInput {
  readonly context: RuleContext;
  readonly receiver: TypeEvidence;
  readonly key: MemberKey;
  readonly access: MemberAccessRole;
  readonly origins: readonly MemberOrigin[];
}

export interface IndexInput {
  readonly context: RuleContext;
  readonly receiver: TypeEvidence;
  readonly key: TypeEvidence;
  readonly access: MemberTypeAccess;
  readonly result: TyId;
}

export interface IterationInput {
  readonly occurrence: NodeRef;
  readonly origin: Origin;
  readonly subject: NodeRef;
  readonly checked: HirIteration;
  readonly receiver: TyId;
}

export interface IndexedIterationDecision {
  readonly index: ArrayIndexDecision;
  readonly advance: OperationDecision;
}

export interface PropertyKeyIterationDecision extends IndexedIterationDecision {
  readonly keys: OperationDecision;
}

export interface StringIterationDecision {
  readonly test: OperationDecision;
  readonly width: OperationDecision;
  readonly value: OperationDecision;
  readonly advance: OperationDecision;
}

export type LiteralConstructionPart =
  | { readonly kind: "property-spread"; readonly occurrence: NodeRef; readonly value: TypeEvidence; readonly keys: readonly string[] }
  | { readonly kind: "element"; readonly occurrence: NodeRef; readonly value: TypeEvidence }
  | { readonly kind: "property"; readonly occurrence: NodeRef; readonly key: MemberKey; readonly value: TypeEvidence;
      readonly destination: ObjectFieldDestination | null }
  | { readonly kind: "spread"; readonly occurrence: NodeRef; readonly value: TypeEvidence };

export interface LiteralConstructionInput {
  readonly context: RuleContext;
  readonly construction: "object" | "structural" | "instance" | "array";
  readonly parts: readonly LiteralConstructionPart[];
  readonly destination: TypeEvidence | null;
  readonly result: TypeEvidence;
}

export interface CandidateArgument {
  readonly placement?: NativeArgumentPassing;
  readonly occurrence: NodeRef;
  readonly kind: "value" | "spread";
  readonly value: TypeEvidence;
  readonly tuple: readonly TypeEvidence[] | null;
}

export interface CallOfferSelection extends CandidateEndpoints {
  readonly ordinal: number;
  readonly declaration: DefId;
  readonly bindings: BindingVector;
}

export interface CandidateEndpoint extends CallOfferSelection {
  readonly conditionalFailure: Diagnostic | null;
}

export interface CandidateInput {
  readonly context: RuleContext;
  readonly kind: "call" | "value-call" | "construct" | "accessor-get" | "accessor-set";
  readonly callee: TypeEvidence;
  readonly receiver: TypeEvidence | null;
  readonly typeArguments: readonly TypeEvidence[];
  readonly arguments: readonly CandidateArgument[];
  readonly candidates: readonly CandidateEndpoint[];
}

export interface AuthoredExecutableOffers {
  readonly offers: HirAuthoredOffers;
  readonly family: HirCallableFamily;
}

export interface AuthoredCandidateInput {
  readonly context: RuleContext;
  readonly implementation: DefId;
  readonly callee: TypeEvidence;
  readonly arguments: readonly CandidateArgument[];
}

export interface OperatorInput {
  readonly context: RuleContext;
  readonly operator: HirUnaryOperator | HirBinaryOperator;
  readonly operands: readonly TypeEvidence[];
  readonly permissionScope: NodeRef | null;
}

export interface LiteralFitInput {
  readonly context: RuleContext;
  readonly literal: LiteralValue;
  readonly destination: TypeEvidence;
}

export interface ProtocolInput<Kind extends ProtocolKind = ProtocolKind> {
  readonly context: RuleContext;
  readonly kind: Kind;
  readonly asynchronous: boolean;
  readonly subject: TypeEvidence | null;
  readonly operands: readonly TypeEvidence[];
  readonly completion: TyId | null;
  readonly yielded: TyId | null;
  readonly sent: TyId | null;
  readonly thrown: TyId;
}

export type ReachedProtocolInput = ProtocolInput<Exclude<ProtocolKind, "await">>
  | (ProtocolInput<"await"> & { readonly source: Extract<HirNode, { readonly kind: "AwaitExpression" }> });

export interface RefinementInput {
  readonly context: RuleContext;
  readonly source: TypeEvidence;
  readonly checked: TypeEvidence;
}

export interface LibraryInput {
  readonly context: RuleContext;
  readonly declaration: DefId;
  readonly receiver: TypeEvidence | null;
  readonly arguments: readonly TypeEvidence[];
  readonly result: TypeEvidence;
}

export interface CoreInput {
  readonly context: RuleContext;
  readonly captured: HirCoreCapture;
  readonly declaration: DefId;
  readonly operands: readonly TypeEvidence[];
  readonly result: TypeEvidence;
  readonly permissionScope: NodeRef | null;
}

export type FailureKind = "none" | CheckFailure;

export type CheckRequirement =
  | { readonly kind: "none" }
  | { readonly kind: "required"; readonly failure: CheckFailure };

export type OperationExecution =
  | { readonly kind: "pure" }
  | { readonly kind: "array-initialization" }
  | { readonly kind: "object-initialization" }
  | { readonly kind: "suspension" }
  | { readonly kind: "invocation"; readonly writesStorage: boolean; readonly failure: FailureKind };

export type AccessorReceiver = { readonly receiver: ReceiverAccess }
  | { readonly receiver: "static"; readonly qualifier: CheckedClassQualifier };

export type AccessLocation =
  | { readonly kind: "structural-property" }
  | { readonly kind: "data"; readonly check: CheckRequirement; readonly receiver: ReceiverAccess }
  | { readonly kind: "static"; readonly field: ItemNodeRef; readonly qualifier: "name" | "evaluate" }
  | { readonly kind: "method"; readonly call: NodeRef }
  | ({ readonly kind: "accessor" } & AccessorReceiver);

// The logical capture of one captured local. A captured location preserves its source location identity: the closure and
// the creating body denote the same storage. A captured value is the value the binding holds at creation; when that value
// is an object reference, the object's contents stay shared and writable through it, so a captured value says nothing
// about immutability of contents. Neither selects a physical copy: Origins' and PointerBacking's facts and the native
// compiler justify any later representation.
export type LogicalCapture = "captured-value" | "captured-location";

// One capture: the captured source local and its logical capture. The creator's decision and the created body state the
// same rows in the same order.
export interface CaptureRowOf<Capture extends LogicalCapture | null> {
  readonly local: LocalRef;
  readonly capture: Capture;
}

// A row of a closure decision: the capture is decided.
export type CaptureRow = CaptureRowOf<LogicalCapture>;

// A row of a created body. Its capture is the creator's decided row; it is null only in the parametric template of a body
// whose creator saved the closure rule for instantiation, and then on every row: each instance carries the decided rows.
export type BodyCaptureRow = CaptureRowOf<LogicalCapture | null>;

export interface NativeCodeValueDecision {
  readonly carrier: TyId;
  readonly captures: readonly CaptureRow[];
  readonly execution: { readonly kind: "pure" };
}

export type ClosureDecision = NativeCodeValueDecision | {
  readonly carrier: TyId;
  readonly binding: "receiver" | "unbound";
  readonly execution: { readonly kind: "invocation"; readonly writesStorage: false; readonly failure: CheckFailure };
};

// The ready evidence of one captured local, in the order of the closure's captured locals: its identity, its type, and
// whether its binding can be reassigned by its declaration. The fact is about the binding, not about the object it holds,
// and not about whether a reassignment occurs.
export interface ClosureCaptureEvidence extends CaptureModeEvidence {
  readonly value: TypeEvidence;
}

export type ReferenceHoldingOf = (type: Extract<TypeTerm, { readonly kind: "declared" }>) => boolean | TypePublicationStop;

export interface ClosureInput {
  readonly context: RuleContext;
  readonly callable: TypeEvidence;
  readonly capturesReceiver: boolean;
  readonly captures: readonly ClosureCaptureEvidence[];
}

export type ConversionKind = "native-sum-transfer" | "string-reference-view" | "optional-reference-view" | "numeric" | "integer-to-float" | "exact-integer-to-float" | "optional-integer-literal" | "literal-fit" | "absence" | "optional-injection" | "shape" | "callable" | "readonly" | "nominal-reference-view";

export type AbsenceTransport = "value" | "tuple-argument";

export type ScalarEmbedding = {
  readonly kind: "conversion";
  readonly check: CheckRequirement;
} & (
  | { readonly conversion: "absence"; readonly transport: AbsenceTransport }
  | { readonly conversion: Exclude<ConversionKind, "absence"> }
);

export type SelectedEmbedding =
  | { readonly kind: "identity" }
  | { readonly kind: "native-sum"; readonly injection: NativeSumInjection }
  | ScalarEmbedding;

export type EmbeddingDecision = SelectedEmbedding
  | { readonly kind: "refused"; readonly reason: "incompatible-domain" | "lossy-numeric" };

export type BoundEmbedding =
  | { readonly kind: "decided"; readonly decision: SelectedEmbedding }
  | { readonly kind: "error"; readonly error: ErrorValue };

export interface MemberDecision extends MemberStorageSelection {
  readonly read: TyId | null;
  readonly write: TyId | null;
  readonly getter: HirCallableEndpoint | null;
  readonly setter: HirCallableEndpoint | null;
  readonly location: AccessLocation;
}

interface IndexStorage {
  readonly receiver: TyId;
  readonly key: TyId;
  readonly read: TyId | null;
  readonly write: TyId | null;
}

export interface ArrayIndexDecision extends IndexStorage {
  readonly carrier: NativeArrayCarrier;
  readonly holding: ReceiverAccess;
  readonly failure: CheckFailure;
  readonly writeCheck: "before-value" | "after-value" | null;
}

export type IndexDecision = ArrayIndexDecision | (IndexStorage & { readonly carrier: "tuple"; readonly ordinal: number });

export type IntegerArgumentFit = "integer-widen" | "integer-check-abort" | "integer-check-unwind";
export type ArgumentConversionKind = "native-sum-transfer" | "string-reference-view" | "optional-reference-view" | IntegerArgumentFit | "integer-to-float" | "optional-integer-literal" | "literal-fit" | "absence" | "optional-injection" | "callable" | "nominal-reference-view";
export type IsIntegerArgumentFit = (fit: ArgumentConversionKind) => fit is IntegerArgumentFit;
export type IntegerArgumentFitOf = (flow: NativeIntegerTransfer) => IntegerArgumentFit | "lossy-numeric" | null;
export type IntegerEmbeddingMatches = (flow: NativeIntegerTransfer, check: CheckRequirement) => boolean;
export type ScalarEmbeddingOf = (fit: ArgumentConversionKind, absence: AbsenceTransport) => ScalarEmbedding;
export interface ArgumentConversion {
  readonly from: TyId;
  readonly to: TyId;
  readonly kind: ArgumentConversionKind;
}

export type ParameterMapping =
  | { readonly kind: "argument"; readonly parameter: number; readonly argument: number; readonly component: number | null; readonly passing: PassingMode }
  | { readonly kind: "returned-location"; readonly parameter: number; readonly argument: number; readonly component: null;
      readonly passing: NativeResultLocation | "byref-writeonly-must-init"; readonly location: NativeResultLocation }
  | { readonly kind: "converted-argument"; readonly parameter: number; readonly argument: number; readonly component: number | null;
      readonly passing: "by-value"; readonly conversion: ArgumentConversion }
  | { readonly kind: "sum-argument"; readonly parameter: number; readonly argument: number; readonly component: number | null;
      readonly passing: "by-value"; readonly injection: NativeSumInjection }
  | { readonly kind: "reference-argument"; readonly parameter: number; readonly argument: number; readonly component: null;
      readonly passing: "by-value"; readonly view: ReferenceArgumentView }
  | { readonly kind: "default"; readonly parameter: number; readonly initializer: BodyId }
  | { readonly kind: "omitted"; readonly parameter: number; readonly type: TyId }
  | { readonly kind: "native-default"; readonly parameter: number; readonly type: TyId }
  | { readonly kind: "rest"; readonly parameter: number; readonly arguments: readonly number[]; readonly passing: PassingMode }
  | { readonly kind: "array-rest"; readonly parameter: number; readonly arguments: readonly number[]; readonly passing: PassingMode;
      readonly plan: NativeArrayPlan };

export interface CompletionEndpoint {
  readonly signature: SigId;
  readonly completion: TyId;
  readonly yielded: TyId | null;
  readonly sent: TyId | null;
}

export interface ApplicationSelection {
  readonly candidate: number;
  readonly advertised: HirCallableEndpoint;
  readonly api: HirCallableEndpoint;
  readonly bindings: BindingVector;
  readonly implementationBindings: BindingVector;
  readonly parameters: readonly ParameterMapping[];
  readonly completion: CompletionEndpoint;
  readonly activation: HandleActivation | null;
}

export interface ApplicationDecision extends ApplicationSelection {
  readonly result: TyId;
}

export interface OverloadResultInput {
  readonly context: RuleContext;
  readonly selection: ApplicationSelection;
}

export interface ThrowOperandUseInput {
  readonly instance: BodyInstance;
  readonly statement: NodeRef;
  readonly operand: NodeRef;
  readonly origin: Origin;
  readonly selected:
    | { readonly kind: "value"; readonly producer: NodeRef; readonly type: TyId }
    | { readonly kind: "application"; readonly producer: NodeRef; readonly decision: ApplicationDecision };
}

export interface ConstructionPartDecision {
  readonly part: number;
  readonly source: NodeRef;
  readonly destination: TypeComponent;
  readonly member: MemberDecision | null;
  readonly embedding: EmbeddingDecision;
}

export type NativeArrayConstructionPart =
  | { readonly kind: "element"; readonly source: NodeRef; readonly component: number | null; readonly embedding: EmbeddingDecision }
  | { readonly kind: "spread"; readonly source: NodeRef };

export interface NativeArrayConstructionOperation {
  readonly kind: "exact-array-construction";
  readonly extent: NativeIntegerPrimitive;
  readonly holding: ReceiverAccess;
  readonly extentFailure: CheckFailure;
  readonly allocationFailure: CheckFailure;
  readonly parts: readonly NativeArrayConstructionPart[];
}

export type ObjectFieldInitialization = (ObjectInitializationSlot & {
  readonly source: NodeRef;
  readonly embedding: EmbeddingDecision;
}) | { readonly kind: "spread"; readonly source: NodeRef; readonly properties: readonly { readonly name: string; readonly storage: TyId }[] };

export interface NativeClosureAllocation {
  readonly kind: "closure-allocate";
  readonly binding: "receiver" | "unbound";
  readonly instance: BodyInstance;
  readonly provided: number;
}

export interface ProtocolStepDecision {
  readonly role: "acquire" | "next" | "done" | "value" | "finish" | "fail" | "await" | "dispose" | "completion";
  readonly operation: ProtocolStepOperation;
  readonly operands: readonly TyId[];
  readonly result: TyId;
}

export type ProtocolStepOperation =
  | { readonly kind: "call"; readonly application: ApplicationDecision }
  | { readonly kind: "core"; readonly declaration: DefId; readonly bindings: BindingVector }
  | { readonly kind: "await"; readonly route: "immediate" | "native-promise" }
  | { readonly kind: "completion" };

export type IntrinsicAwaitRouteOf = (decision: OperationDecision) => "native-promise" | "immediate" | null;

export type IntegerShiftOperation = { readonly kind: "integer-shift"; readonly carrier: NativeIntegerPrimitive; readonly count: NativeShiftCountLaw } &
  ({ readonly operator: "<<"; readonly overflow: NativeOverflowLaw } | { readonly operator: ">>" | ">>>" });

export type OperationIdentity =
  | { readonly kind: "mixed-integer-comparison"; readonly operator: "==" | "!=" | "===" | "!==" | "<" | "<=" | ">" | ">=";
      readonly left: NativeIntegerPrimitive; readonly right: NativeIntegerPrimitive }
  | { readonly kind: "floating-arithmetic"; readonly operator: NativeFloatingOperation; readonly carrier: NativeBinaryFloatPrimitive;
      readonly widening: NativeFloatingWidening | null; readonly law: NativeFloatingArithmeticLaw }
  | { readonly kind: "integer-division"; readonly law: NativeIntegerDivisionLaw }
  | IntegerShiftOperation
  | { readonly kind: "native-operator"; readonly operator: HirUnaryOperator | Exclude<HirBinaryOperator, "/" | "%" | "<<" | ">>" | ">>>">; readonly carrier: NativePrimitive }
  | { readonly kind: "bigint-operator"; readonly operator: "==" | "!=" | "===" | "!==" | "<" | "<=" | ">" | ">=" }
  | { readonly kind: "string-operator"; readonly operator: "+" | "==" | "!=" | "===" | "!==" | "<" | "<=" | ">" | ">=" }
  | { readonly kind: "string-interpolation" }
  | { readonly kind: "boolean-operator"; readonly operator: "!" | "&&" | "||" | "==" | "!=" | "===" | "!==" }
  | { readonly kind: "native-sum-equality"; readonly alternative: TyId | null; readonly negated: boolean }
  | { readonly kind: "optional-scalar-equality"; readonly carrier: "bool" | "string" | NativeIntegerPrimitive | NativeBinaryFloatPrimitive; readonly negated: boolean }
  | { readonly kind: "absence-test"; readonly negated: boolean }
  | { readonly kind: "reference-identity"; readonly negated: boolean }
  | { readonly kind: "class-test"; readonly target: ItemNodeRef; readonly qualifier: NodeRef }
  | { readonly kind: "array-extent"; readonly declaration: ItemNodeRef; readonly holding: ReceiverAccess }
  | { readonly kind: "string-extent"; readonly declaration: ItemNodeRef }
  | { readonly kind: "string-search"; readonly declaration: ItemNodeRef }
  | { readonly kind: "utf16-string-iteration"; readonly step: "test" | "width" | "value" }
  | { readonly kind: "property-key-view" }
  | { readonly kind: "array-construction"; readonly parts: readonly ConstructionPartDecision[] }
  | { readonly kind: "object-construction"; readonly allocationFailure: CheckFailure; readonly fields: readonly ObjectFieldInitialization[] }
  | NativeArrayConstructionOperation
  | NativeClosureAllocation
  | { readonly kind: "protocol"; readonly protocol: ProtocolKind; readonly asynchronous: boolean;
      readonly steps: readonly ProtocolStepDecision[]; readonly value: TyId; readonly completion: TyId;
      readonly yielded: TyId | null; readonly sent: TyId | null; readonly thrown: TyId }
  | { readonly kind: "conversion"; readonly from: TyId; readonly to: TyId; readonly embedding: EmbeddingDecision }
  | { readonly kind: "native-sum-projection"; readonly from: TyId; readonly to: TyId }
  | { readonly kind: "library" | "core"; readonly declaration: DefId; readonly bindings: BindingVector }
  | { readonly kind: "pointer-address" | "pointer-read" | "pointer-write" | "pointer-offset" }
  | { readonly kind: "native-default" }
  | { readonly kind: "runtime-category"; readonly present: "boolean" | "number" | "bigint" | "string" | "object" | "function";
      readonly testAbsence: boolean }
  | { readonly kind: "runtime-category"; readonly present: "union";
      readonly numericBases: readonly CheckedNumericBase[] }
  | { readonly kind: "discard" | "unsafe-context" };

export interface OperationDecision {
  readonly kind: "selected";
  readonly operation: OperationIdentity;
  readonly operands: readonly TyId[];
  readonly result: TyId;
  readonly execution: OperationExecution;
}

export interface NativeArrayPlan extends OperationDecision {
  readonly operation: NativeArrayConstructionOperation;
  readonly execution: { readonly kind: "array-initialization" };
}

export type DeferredInvocation =
  | { readonly rule: "embed"; readonly input: EmbedInput }
  | { readonly rule: "domain-fit"; readonly input: DomainFitInput }
  | { readonly rule: "memory-equivalent"; readonly input: MemoryEquivalentInput }
  | { readonly rule: "member"; readonly input: MemberInput }
  | { readonly rule: "index"; readonly input: IndexInput }
  | { readonly rule: "construct-literal"; readonly input: LiteralConstructionInput }
  | { readonly rule: "candidate"; readonly input: CandidateInput }
  | { readonly rule: "authored-candidate"; readonly input: AuthoredCandidateInput }
  | { readonly rule: "overload-result"; readonly input: OverloadResultInput }
  | { readonly rule: "operator"; readonly input: OperatorInput }
  | { readonly rule: "literal-fit"; readonly input: LiteralFitInput }
  | { readonly rule: "protocol"; readonly input: ProtocolInput }
  | { readonly rule: "refinement"; readonly input: RefinementInput }
  | { readonly rule: "library"; readonly input: LibraryInput }
  | { readonly rule: "core"; readonly input: CoreInput }
  | { readonly rule: "closure"; readonly input: ClosureInput };

export interface DeferredDecision {
  readonly invocation: DeferredInvocation;
  readonly result: TyId;
}

export type RuleOutcome<Decision> =
  | { readonly kind: "decided"; readonly decision: Decision }
  | { readonly kind: "deferred"; readonly deferred: DeferredDecision };

export interface NarrowedRefinement {
  readonly kind: "narrowed";
  readonly source: TyId;
  readonly result: TyId;
  readonly failure: CheckFailure;
}

export interface ClassNarrowedRefinement {
  readonly kind: "class-narrowed";
  readonly source: TyId;
  readonly result: TyId;
  readonly predicate: NodeRef;
  readonly target: ItemNodeRef;
  readonly failure: CheckFailure;
}

export type RefinementDecision = { readonly kind: "identity"; readonly type: TyId } | NarrowedRefinement | ClassNarrowedRefinement
  | { readonly kind: "guarded-read"; readonly source: TyId; readonly result: TyId; readonly predicate: NodeRef };

export interface InferenceValue {
  readonly value: TypeEvidence;
  readonly error: ErrorValue | null;
}

export interface FinalVariable extends InferenceValue {
  readonly variable: number;
}

export interface VariableBound extends InferenceValue {
  readonly contribution: ContributionKey;
  readonly variable: number;
  readonly kind: "producer" | "demand";
}

export interface FinalizationInput {
  readonly variable: InferenceVariable;
  readonly producers: readonly VariableBound[];
  readonly demands: readonly VariableBound[];
  readonly inferredTypeBound: CapturedFact<TyId> | null;
  readonly default: DefaultConstraint | null;
  readonly declaredConstraint: InferenceValue | null;
  readonly declaredDefault: InferenceValue | null;
}

export interface BoundCheckInput {
  readonly origin: Origin;
  readonly variable: InferenceVariable;
  readonly final: InferenceValue;
  readonly bound: VariableBound;
}

export type BoundCheckOutcome =
  | { readonly kind: "error"; readonly error: ErrorValue }
  | { readonly kind: "satisfied"; readonly embedding: EmbeddingDecision }
  | { readonly kind: "refused"; readonly reason: "signature-use-demand" | "conflicting-destinations" | "accumulator-widening" | "binder-constraint" | "literal-inexact" };

export interface RuleWork {
  readonly typeWork: TypePublicationWork;
  readonly unit: UnitRequest;
}

export type ReadReferenceArgument = (request: ReferenceArgumentRequest) => ReferenceArgumentView | null;
export type ReadNativeArgumentStorage = (occurrence: NodeRef) => "mutable" | "readonly" | NativeResultLocation | null;

export type CheckedExecutionBodyOf = (body: BodyId) => {
  readonly body: BodyId;
  readonly owner: DefId;
  readonly suspension: HirExecutionSuspension | null;
} | null;

export interface CandidateSource {
  readonly referenceArgument: ReadReferenceArgument;
  readonly nativeArgumentStorage: ReadNativeArgumentStorage;
  readonly checkedBodyOf: CheckedExecutionBodyOf;
  readonly staticQualifier: (occurrence: NodeRef, declaration: DefId, receiver: TyId,
    admit: (work: number, records: number) => boolean) => boolean;
}

export interface VariableRule {
  readonly finalize: (input: FinalizationInput) => Result<InferenceValue>;
  readonly check: (input: BoundCheckInput, work: RuleWork) => Result<BoundCheckOutcome>;
}

export interface EnumerationInput<ConstraintKind extends Constraint> {
  readonly group: GroupId;
  readonly remainingContributions: number;
  readonly constraint: ConstraintKind;
  readonly reference: ConstraintRef;
  readonly variables: readonly InferenceVariable[];
  readonly candidates: readonly InferenceCandidateList[];
  readonly evidence: readonly InferenceValue[];
}

export interface ContributionEvaluation<ConstraintKind extends Constraint> {
  readonly contribution: AtomicContribution;
  readonly constraint: ConstraintKind;
  readonly candidates: readonly InferenceCandidateList[];
  readonly evidence: readonly InferenceValue[];
  readonly reads: readonly FinalVariable[];
}

export type ConstraintDecision =
  | { readonly kind: "error"; readonly error: ErrorValue }
  | { readonly kind: "eq"; readonly equivalent: boolean }
  | { readonly kind: "flow" | "literal"; readonly embedding: EmbeddingDecision }
  | { readonly kind: "member"; readonly member: MemberDecision; readonly refinement: NarrowedRefinement | null }
  | { readonly kind: "index"; readonly index: IndexDecision }
  | { readonly kind: "call"; readonly application: ApplicationDecision;
      readonly operation: RuleOutcome<OperationDecision> | null }
  | { readonly kind: "construct"; readonly construction: ClassConstructionDecision }
  | { readonly kind: "op" | "construct-literal" | "protocol"; readonly operation: OperationDecision }
  | { readonly kind: "selection"; readonly result: TyId }
  | { readonly kind: "coalesce"; readonly result: TyId; readonly disposition: "left" | "right" | "dynamic"; readonly literalInputs: "left" | "right" | "both" | null }
  | { readonly kind: "iteration"; readonly iteration: IteratorDecision }
  | { readonly kind: "refine"; readonly refinement: RefinementDecision }
  | { readonly kind: "default"; readonly type: TyId }
  | { readonly kind: "closure"; readonly closure: ClosureDecision }
  | { readonly kind: "deferred"; readonly deferred: DeferredDecision };

export interface ContributionOutcome {
  readonly bounds: readonly VariableBound[];
  readonly decision: ConstraintDecision | null;
  readonly selectedCandidate: number | null;
}

export type TypePatternMatchOutcome = "match" | "no-match";

export interface TypeProductionNeed {
  readonly kind: "produceType";
  readonly request: TypeProductionRequest;
}

export interface TypeProductionAnswer {
  readonly kind: "produceType";
  readonly value: TypeEvidence;
  readonly origin: UnitRef;
  readonly error: ErrorValue | null;
}

export type MemberTypeNeed =
  | { readonly kind: "membersOf"; readonly request: MemberInventoryRequest }
  | { readonly kind: "memberTypeOf"; readonly request: MemberTypeRequest };

export type MemberTypeAnswer =
  | { readonly kind: "membersOf"; readonly request: MemberInventoryRequest; readonly value: MemberInventory }
  | { readonly kind: "memberTypeOf"; readonly request: MemberTypeRequest; readonly value: MemberTypes;
      readonly origin: UnitRef; readonly error: ErrorValue | null };

interface AccessorRequestSite {
  readonly occurrence: NodeRef;
  readonly receiver: TyId;
  readonly key: MemberKey;
  readonly origins: readonly MemberOrigin[];
  readonly origin: Origin;
}

export interface IteratorResultSubject extends IteratorReadRole {
  readonly next: ReadyIteratorCall;
}

export interface IteratorMemberInput {
  readonly subject: IteratorResultSubject;
  readonly occurrence: NodeRef;
  readonly receiver: TyId;
  readonly original: HirIteratorRead;
  readonly origin: Origin;
}

export type ReadyIteratorMember = {
  readonly input: IteratorMemberInput;
  readonly inventory: MemberInventory;
  readonly ordinal: number;
} & (
  | { readonly kind: "property"; readonly answer: Extract<MemberTypeAnswer, { readonly kind: "memberTypeOf" }> }
  | { readonly kind: "getter"; readonly getter: AppliedAccessorArm }
);

export type AccessorArmRequest = AccessorRequestSite & (
  | { readonly operand: NodeRef; readonly access: MemberTypeAccess; readonly role: "getter" | "setter" }
  | { readonly result: IteratorResultSubject; readonly ordinal: number; readonly access: "read"; readonly role: "getter" }
);

export type QualifiedAccessorArm = AccessorReceiver & {
  readonly selection: AccessorArmRequest;
  readonly endpoint: HirCallableEndpoint;
  readonly request: SignatureRequest;
  readonly unit: UnitRequest;
};

export interface IteratorCallRequest {
  readonly occurrence: NodeRef;
  readonly role: IteratorCallRole;
  readonly origin: Origin;
}

export interface QualifiedIteratorCall {
  readonly selection: IteratorCallRequest;
  readonly original: HirIteratorCall;
  readonly receiver: TyId;
  readonly optional: boolean;
  readonly endpoint: HirCallableEndpoint;
  readonly request: SignatureRequest;
  readonly unit: UnitRequest;
}

export interface AppliedIteratorCall {
  readonly kind: "iterator-call";
  readonly value: "applied";
  readonly call: QualifiedIteratorCall;
  readonly signature: Signature;
  readonly origin: UnitRef;
  readonly error: ErrorValue | null;
}

export type IteratorCallAnswer = AppliedIteratorCall
  | { readonly kind: "iterator-call"; readonly value: "unavailable"; readonly selection: IteratorCallRequest };

export interface IteratorResultAnswer {
  readonly kind: "iterator-result";
  readonly request: AppliedIteratorCall;
  readonly signature: Signature;
}

export type ReadyIteratorCall = AppliedIteratorCall | IteratorResultAnswer;

export interface ReadyIteratorCalls {
  readonly acquire: ReadyIteratorCall;
  readonly next: ReadyIteratorCall;
  readonly reads: readonly ReadyIteratorMember[];
  readonly close: ReadyIteratorCall | null;
}

export type IteratorCallsOf = (occurrence: NodeRef) => ReadyIteratorCalls | null;

export interface IteratorCallDecision {
  readonly endpoint: HirCallableEndpoint;
  readonly signature: SigId;
  readonly bindings: BindingVector;
}

export type IteratorReadDecision = IteratorReadRole & (
  | { readonly kind: "getter"; readonly getter: IteratorCallDecision }
  | { readonly kind: "field"; readonly field: { readonly decision: MemberDecision; readonly getter: null; readonly setter: null } }
  | { readonly kind: "declared-property" }
);

export interface IteratorDecision {
  readonly receiver: TyId;
  readonly acquire: IteratorCallDecision;
  readonly next: IteratorCallDecision;
  readonly reads: readonly IteratorReadDecision[];
  readonly close: { readonly optional: boolean; readonly call: IteratorCallDecision } | null;
}

export interface AppliedAccessorArm {
  readonly qualified: QualifiedAccessorArm;
  readonly signature: Signature;
  readonly signatureId: SigId;
  readonly receiver: TyId;
  readonly origin: UnitRef;
}

export interface AppliedAccessorSelection {
  readonly getter: AppliedAccessorArm | null;
  readonly setter: AppliedAccessorArm | null;
}

export type ReadyMemberSelection = { readonly occurrence: NodeRef } & (
  | { readonly inventory: MemberInventory; readonly accessors?: never; readonly inheritedField?: never }
  | { readonly inventory: MemberInventory | null; readonly accessors: AppliedAccessorSelection; readonly inheritedField?: never }
  | { readonly inventory: MemberInventory; readonly accessors?: never; readonly inheritedField: BindingVector });

export type MemberRuleNeed = MemberTypeNeed | { readonly kind: "accessorArm"; readonly request: AccessorArmRequest };

export type MemberRuleAnswer = MemberTypeAnswer
  | { readonly kind: "accessorArm"; readonly arm: AppliedAccessorArm; readonly error: ErrorValue | null };

export type MemberRuleStep<Value, State> = Step<Result<Value>, MemberRuleNeed, State, Diagnostic>;

export type MemberRuleResult =
  | { readonly kind: "decided"; readonly decision: MemberDecision }
  | { readonly kind: "error"; readonly error: ErrorValue };

export type MemberRuleCompletion =
  | { readonly kind: "iterator-read"; readonly value: ReadyIteratorMember | ErrorValue }
  | { readonly kind: "member"; readonly value: MemberRuleResult }
  | { readonly kind: "contribution"; readonly value: ContributionOutcome }
  | { readonly kind: "accessor"; readonly value: ContributionOutcome; readonly accessors: AppliedAccessorSelection };

export interface BoundSourceObjectField {
  readonly field: SourceObjectField;
  readonly bindings: BindingVector;
}

export type BoundMemberStorage = BoundSourceObjectField |
  { readonly nativeField: DefId; readonly receiver: TyId; readonly holding: ReceiverAccess; readonly bindings: BindingVector } |
  { readonly staticField: CheckedClassStaticField; readonly bindings: BindingVector };

export interface BoundMethodCallee {
  readonly call: NodeRef;
  readonly declaration: DefId;
  readonly bindings: BindingVector;
  readonly offer: CapturedFact<CandidateEndpoints>;
  readonly designatorRead: TyId | null;
}

export interface MemberContributionScheme<State> {
  readonly enumerate: (input: EnumerationInput<MemberConstraint>) => Result<readonly AtomicContribution[]>;
  readonly evaluate: (input: ContributionEvaluation<MemberConstraint> & {
    readonly origin: Origin; readonly storage: BoundMemberStorage | null; readonly checkedRead: TyId | null;
    readonly method: BoundMethodCallee | null; readonly nativeProperty: boolean;
    readonly requiredReference: TyId | null;
  }, work: RuleWork) =>
    MemberRuleStep<MemberRuleCompletion, State>;
}

export interface ConstraintScheme<ConstraintKind extends Constraint> {
  readonly enumerate: (input: EnumerationInput<ConstraintKind>) => Result<readonly AtomicContribution[]>;
  readonly evaluate: (input: ContributionEvaluation<ConstraintKind>) => Result<ContributionOutcome>;
}

export interface EqualityContributionScheme {
  readonly enumerate: (input: EnumerationInput<EqualityConstraint>) => Result<readonly AtomicContribution[]>;
  readonly evaluate: (input: ContributionEvaluation<EqualityConstraint> & { readonly origin: () => Origin }, work: RuleWork) =>
    Result<ContributionOutcome>;
}

export interface ClosureContributionScheme {
  readonly enumerate: (input: EnumerationInput<ClosureConstraint> & { readonly origin: Origin; readonly contextual: readonly ContextualFormalSlot[] },
    work: RuleWork) => Result<readonly AtomicContribution[]>;
  readonly evaluate: (input: ContributionEvaluation<ClosureConstraint> & { readonly origin: Origin; readonly contextual: readonly ContextualFormalSlot[] },
    work: RuleWork) =>
    Result<ContributionOutcome> | ClosurePlacementPressure;
}

export interface ClosurePlacementPressure {
  readonly kind: "closure-placement";
  readonly completion: TyId;
  readonly captures: readonly ClosureCaptureEvidence[];
  readonly complete: (outcome: Result<RuleOutcome<ClosureDecision>>) => Result<ContributionOutcome>;
}

export interface ProtocolContributionScheme {
  readonly enumerate: (input: EnumerationInput<ProtocolConstraint>) => Result<readonly AtomicContribution[]>;
  readonly evaluate: (input: ContributionEvaluation<ProtocolConstraint>, selection: IteratorDecision | RuleOutcome<OperationDecision> | ErrorValue) => Result<ContributionOutcome>;
}

export interface PaidConstraintScheme<ConstraintKind extends Constraint> {
  readonly enumerate: (input: EnumerationInput<ConstraintKind>) => Result<readonly AtomicContribution[]>;
  readonly evaluate: (input: ContributionEvaluation<ConstraintKind> & { readonly origin: Origin }, work: RuleWork) => Result<ContributionOutcome>;
}

export interface FlowContributionScheme {
  readonly enumerate: (input: EnumerationInput<FlowConstraint>) => Result<readonly AtomicContribution[]>;
  readonly evaluate: (input: ContributionEvaluation<FlowConstraint> & { readonly origin: Origin;
    readonly scopeOf: () => BindingScope;
    readonly qualification: FlowQualification | null }, work: RuleWork) => NominalSelection<ContributionOutcome | DetectedFlowContribution>;
}

export interface DetectedFlowContribution extends ContributionOutcome {
  readonly decision: Extract<ConstraintDecision, { readonly kind: "error" }>;
  readonly emission: UnitDiagnostic;
}

export interface QualifiedReferencePresence {
  readonly at: NodeRef;
  readonly presence: SourceObjectFieldPresence;
}

export interface QualifiedOptionalReturn {
  readonly kind: "return";
  readonly at: ItemNodeRef;
  readonly operand: NodeRef;
  readonly presence: SourceObjectFieldPresence;
}

export type FlowQualification = QualifiedOptionalReturn
  | { readonly kind: "reference"; readonly role: "return" | "initialization"; readonly at: ItemNodeRef; readonly operand: NodeRef;
      readonly from: TyId; readonly to: TyId };

export interface QualifiedOperatorPresence extends QualifiedReferencePresence {
  readonly kind: "absence";
  readonly operand: 0 | 1;
}

export type OperatorQualification =
  | QualifiedOperatorPresence
  | { readonly kind: "numeric-category"; readonly bases: readonly CheckedNumericBase[] }
  | { readonly kind: "sum-equality"; readonly referenceHolding: ReferenceHoldingOf }
  | { readonly kind: "nominal-reference-equality"; readonly left: Extract<TypeTerm, { readonly kind: "declared" }>;
      readonly right: Extract<TypeTerm, { readonly kind: "declared" }> }
  | { readonly kind: "class-test"; readonly source: CheckedClassTest };

export interface OperatorContributionScheme {
  readonly enumerate: (input: EnumerationInput<OperatorConstraint>) => Result<readonly AtomicContribution[]>;
  readonly evaluate: (input: ContributionEvaluation<OperatorConstraint> & {
    readonly qualification: OperatorQualification | null;
    readonly origin: () => Origin;
  }, work: RuleWork) => Result<ContributionOutcome>;
}

export interface IndexContributionScheme {
  readonly enumerate: (input: EnumerationInput<IndexConstraint>) => Result<readonly AtomicContribution[]>;
  readonly evaluate: (input: ContributionEvaluation<IndexConstraint> & { readonly origin: Origin }, work: RuleWork) => Result<ContributionOutcome>;
}

export interface ConstructionContributionScheme {
  readonly enumerate: (input: EnumerationInput<LiteralConstructionConstraint>) => Result<readonly AtomicContribution[]>;
  readonly evaluate: (input: ContributionEvaluation<LiteralConstructionConstraint> & RuleWork & {
    readonly origin: Origin; readonly bindings: BindingVector;
  }) => Result<ContributionOutcome>;
}

export interface CallOfferPressure<Value = ContributionOutcome> {
  readonly kind: "call-offer-pressure";
  readonly applicable: (signature: Signature) => NominalSelection<boolean>;
  readonly select: (candidate: CallOfferSelection) => NominalSelection<Value>;
  readonly exhausted: () => Result<never>;
}

export interface NativeCallOfferPressure {
  readonly kind: "native-call-offer";
  readonly checked: CandidateEndpoint;
  readonly member: MemberDecision | null;
  readonly operands: readonly CandidateArgument[];
  readonly typeArguments: readonly TypeEvidence[];
  readonly select: (candidate: CallOfferSelection) => NominalSelection<ContributionOutcome>;
}

export interface CallContributionScheme {
  readonly enumerate: (input: EnumerationInput<CallConstraint> & { readonly authored: boolean; readonly origin: Origin }, work: RuleWork) =>
    Result<readonly AtomicContribution[]>;
  readonly evaluate: (input: ContributionEvaluation<CallConstraint> & RuleWork & CandidateSource & { readonly origin: Origin;
    readonly authored: AuthoredExecutableOffers | null; readonly nativeMethod: MemberDecision | null;
    readonly scope: BindingScope }) =>
    NominalSelection<ContributionOutcome> | CallOfferPressure | NativeCallOfferPressure;
}

export interface ConstructContributionScheme {
  readonly enumerate: (input: EnumerationInput<ConstructConstraint> & CheckedConstruction & {
    readonly origin: Origin; readonly originalCandidate: HirCandidate;
  }) => Result<readonly AtomicContribution[]>;
  readonly evaluate: (input: ContributionEvaluation<ConstructConstraint> & CheckedConstruction & RuleWork & {
    readonly origin: Origin; readonly bindings: BindingVector; readonly referenceArgument: ReadReferenceArgument;
    readonly nativeArgumentStorage: ReadNativeArgumentStorage;
  }) => Result<ContributionOutcome> | ConstructionTargetPressure;
}

export interface ConstructionTargetPressure {
  readonly kind: "construction-target-pressure";
  readonly operands: readonly CandidateArgument[];
  readonly complete: (target: ConstructionTarget) => NominalSelection<ContributionOutcome>;
}

export interface ConstraintSchemes<State> {
  readonly eq: EqualityContributionScheme;
  readonly flow: FlowContributionScheme;
  readonly literal: PaidConstraintScheme<LiteralConstraint>;
  readonly op: OperatorContributionScheme;
  readonly member: MemberContributionScheme<State>;
  readonly index: IndexContributionScheme;
  readonly call: CallContributionScheme;
  readonly construct: ConstructContributionScheme;
  readonly constructLiteral: ConstructionContributionScheme;
  readonly closure: ClosureContributionScheme;
  readonly protocol: ProtocolContributionScheme;
  readonly refine: ConstraintScheme<RefinementConstraint>;
  readonly default: ConstraintScheme<DefaultConstraint>;
}

export interface VariableRules {
  readonly signature: VariableRule;
  readonly local: VariableRule;
  readonly binder: VariableRule;
  readonly literal: VariableRule;
}

export interface RuleTable<State> {
  readonly decideCaptureModes: (input: readonly CaptureModeEvidence[]) => Result<readonly CaptureRow[]>;
  readonly checkThrowOperandUse: (input: ThrowOperandUseInput) => Result<null>;
  readonly embed: (input: EmbedInput, work: RuleWork) => UnitResult<BoundEmbedding>;
  readonly domainFit: (input: DomainFitInput) => Result<RuleOutcome<boolean>>;
  readonly memoryEquivalent: (input: MemoryEquivalentInput) => Result<RuleOutcome<boolean>>;
  readonly member: (input: MemberInput, storage: BoundMemberStorage | null, work: RuleWork) => MemberRuleStep<MemberRuleCompletion, State>;
  readonly iteratorMember: (input: IteratorMemberInput, inventory: Extract<MemberTypeAnswer, { readonly kind: "membersOf" }>,
    work: RuleWork) => MemberRuleStep<MemberRuleCompletion, State>;
  readonly resumeMember: (state: State, answers: readonly MemberRuleAnswer[], work: RuleWork) => MemberRuleStep<MemberRuleCompletion, State>;
  readonly index: (input: IndexInput, work: RuleWork) => Result<RuleOutcome<IndexDecision>>;
  readonly indexedIteration: (input: IterationInput, work: RuleWork) => Result<IndexedIterationDecision>;
  readonly propertyKeyIteration: (input: IterationInput, work: RuleWork) => Result<PropertyKeyIterationDecision>;
  readonly stringIteration: (input: IterationInput, work: RuleWork) => Result<StringIterationDecision>;
  readonly constructLiteral: (input: LiteralConstructionInput, work: RuleWork) => Result<RuleOutcome<OperationDecision>>;
  readonly candidate: (input: CandidateInput, source: CandidateSource, work: RuleWork) => NominalSelection<RuleOutcome<ApplicationDecision>>;
  readonly correspondImplementation: (input: ClassDispatchCorrespondenceInput, work: RuleWork) => Result<ClassDispatchCorrespondence>;
  readonly authoredCandidate: (input: AuthoredCandidateInput, source: CandidateSource, work: RuleWork) => CallOfferPressure<ApplicationDecision>;
  readonly operator: (input: OperatorInput, work: RuleWork) => Result<RuleOutcome<OperationDecision>>;
  readonly literalFit: (input: LiteralFitInput, work: RuleWork) => Result<RuleOutcome<EmbeddingDecision>>;
  readonly protocol: (input: ReachedProtocolInput, work: RuleWork) => Result<RuleOutcome<OperationDecision>>;
  readonly refinement: (input: RefinementInput, view: SourceObjectFieldPresence | CheckedCatchClassView | null, work: RuleWork) =>
    Result<RuleOutcome<RefinementDecision>>;
  readonly library: (input: LibraryInput) => Result<RuleOutcome<OperationDecision>>;
  readonly core: (input: CoreInput) => Result<RuleOutcome<OperationDecision>>;
  readonly closure: (input: ClosureInput, referenceHolding: ReferenceHoldingOf, work: RuleWork) => Result<RuleOutcome<ClosureDecision>>;
  readonly variables: VariableRules;
  readonly constraints: ConstraintSchemes<State>;
}

export interface SolvedConstraint {
  readonly constraint: ConstraintRef;
  readonly decision: ConstraintDecision;
}

export interface RecordedCheck {
  readonly variable: number;
  readonly contribution: ContributionKey;
  readonly bound: VariableBound;
  readonly outcome: BoundCheckOutcome;
}

export interface BodyTyping {
  readonly body: BodyId;
  readonly captures: readonly CaptureRow[];
  readonly signature: SigId;
  readonly completion: TyId;
  readonly yielded: TyId | null;
  readonly sent: TyId | null;
}

export interface Solution {
  readonly group: GroupId;
  readonly variables: readonly FinalVariable[];
  readonly constraints: readonly SolvedConstraint[];
  readonly checks: readonly RecordedCheck[];
  readonly bodies: readonly BodyTyping[];
}

export interface InferenceDeclaration {
  readonly scope: BindingScope;
  readonly parameterCount: number | null;
  readonly endpoints: readonly HirCallableEndpoint[];
  readonly family: HirCallableFamilyMember | null;
}

export interface InferenceNativeFacts extends SelectedFloatingArithmeticFacts, SelectedIntegerFlowFacts, SelectedStringExtentFacts, SelectedLiteralGeometryFacts {
  readonly handleActivation: SelectedHandleActivation;
  readonly carrierHolding: readonly NativeCarrierHolding[];
  readonly arrayExtents: readonly NativeArrayExtent[];
  readonly arrayConstruction: NativeArrayConstruction | null;
  readonly allocationFailure: "observable" | "abort";
  readonly constructionIdentity: "available" | "unavailable";
  readonly nominalReferenceView: "preserve-reference" | null;
  readonly nativeCallableCreation: "native-value" | "allocated-reference" | null;
  readonly nativeReferenceEquality: "callable" | "nominal" | "callable-and-nominal" | null;
  readonly derivedFieldInitialization: "before-base" | "after-base";
  readonly arrayIndexFailure: CheckFailure;
  readonly fixedArrayIndexFailure: CheckFailure;
  readonly absentAccessFailure: CheckFailure;
  readonly typeTestFailure: CheckFailure;
  readonly destinationCheck: "before-value" | "after-value";
}

export type CompareContributionKeys = (left: ContributionKey, right: ContributionKey) => number;
export type CaptureRequiresLocation = (reassignable: boolean, incoming: CaptureSource) => boolean;
export type SameCaptureSource = (left: CaptureSource, right: CaptureSource) => boolean;
