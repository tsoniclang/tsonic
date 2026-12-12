import type { BodyId, DefId, GroupId, LocalRef, NodeRef, Origin, SigId, SourceNodeRef, TyId } from "../ids/contract.js";

export type NativeSignedIntegerPrimitive = "int8" | "int16" | "int32" | "int64" | "int128" | "native-int";
export type NativeUnsignedIntegerPrimitive = "uint8" | "uint16" | "uint32" | "uint64" | "uint128" | "native-uint";
export type NativeIntegerPrimitive = NativeSignedIntegerPrimitive | NativeUnsignedIntegerPrimitive;
export type NativeBinaryFloatPrimitive = "float16" | "float32" | "float64";
export type NativePrimitive = "bool" | "char" | NativeIntegerPrimitive | NativeBinaryFloatPrimitive | "decimal";

export type Intrinsic = "any" | "unknown" | "object" | "void" | "never" | "absence" | "bigint" | "symbol" | "alias-marker";

export interface TypeParameter {
  readonly declaration: DefId;
  readonly constraint: TyId | null;
  readonly default: TyId | null;
}

export type TypeBinding =
  | { readonly kind: "bound"; readonly parameter: DefId; readonly type: TyId }
  | { readonly kind: "rigid"; readonly parameter: DefId };

export type SelfBinding =
  | { readonly kind: "bound"; readonly owner: DefId; readonly type: TyId }
  | { readonly kind: "rigid"; readonly owner: DefId };

export interface BindingVector {
  readonly classBindings: readonly TypeBinding[];
  readonly methodBindings: readonly TypeBinding[];
  readonly capturedBindings: readonly TypeBinding[];
  readonly selfBindings: readonly SelfBinding[];
}

export type ArtifactBindings =
  | { readonly kind: "parametric" }
  | { readonly kind: "instantiated"; readonly bindings: BindingVector };

export interface BodyInstance {
  readonly body: BodyId;
  readonly bindings: ArtifactBindings;
}

/**
 * One execution of a body (COMMON-DATA section 1; Codex K-3367 D): the body instance and the number of arguments the
 * caller provided, which selects the instance's entry. Never an entry ordinal, a first entry or a default of zero.
 * `provided` is data here: whether the instance has an entry for it is checked by the consumer that reads the entry.
 */
export interface BodyEntry {
  readonly instance: BodyInstance;
  readonly provided: number;
}

export type BodyEntrySelection = BodyEntry & { readonly environment?: never };

export interface ReachedClass {
  readonly type: TyId;
  readonly bindings: BindingVector;
}

export interface ReachedCode {
  readonly instance: BodyInstance;
  readonly signature: SigId;
  readonly receiver: ReachedClass | null;
}

export type ReachedInput =
  | { readonly kind: "class"; readonly reached: ReachedClass }
  | { readonly kind: "code"; readonly reached: ReachedCode };

export type ReachedFormal = ReachedInput & { readonly formal: number };

export interface ExecutionEnvironment {
  readonly receiver: ReachedClass | null;
  readonly formals: readonly ReachedFormal[];
}

export type Execution = BodyEntrySelection | (BodyEntry & { readonly environment: ExecutionEnvironment });

export type ClassDispatchRole = "method" | "getter" | "setter";
export type IteratorCallRole = "acquire" | "next" | "close";
export interface IteratorReadRole {
  readonly arm: number;
  readonly member: "done" | "value";
}
export type IteratorExecutionRole = IteratorCallRole | IteratorReadRole;
export type ExecutionDispatchRole = ClassDispatchRole | "code" | IteratorExecutionRole;

export type ConstantReference =
  | { readonly context: "enum-member"; readonly member: DefId; readonly bindings: ArtifactBindings }
  | { readonly context: "fixed-array-extent" | "compile-time"; readonly initializer: BodyInstance };

export type ConstantContext = "enum-member" | "fixed-array-extent" | "compile-time";

export interface ExactRational {
  readonly numerator: bigint;
  readonly denominator: bigint;
  readonly negativeZero: boolean;
}

export type ConstValue = { readonly type: TyId } & (
  | { readonly kind: "number"; readonly value: ExactRational }
  | { readonly kind: "floating"; readonly bits: bigint }
  | { readonly kind: "bigint"; readonly value: bigint }
  | { readonly kind: "string"; readonly value: string }
  | { readonly kind: "boolean"; readonly value: boolean }
  | { readonly kind: "absence" }
  | { readonly kind: "unique-symbol"; readonly declaration: DefId }
  | { readonly kind: "error" }
);

export type NonNumericLiteralValue =
  | { readonly kind: "string"; readonly value: string }
  | { readonly kind: "boolean"; readonly value: boolean }
  | { readonly kind: "absence" }
  | { readonly kind: "unique-symbol"; readonly declaration: DefId };

export type LiteralValue =
  | { readonly kind: "number"; readonly token: string; readonly value: ExactRational }
  | { readonly kind: "bigint"; readonly token: string; readonly value: bigint }
  | NonNumericLiteralValue;

export type LiteralTypeValue =
  | { readonly kind: "number"; readonly value: ExactRational }
  | { readonly kind: "bigint"; readonly value: bigint }
  | NonNumericLiteralValue;

export type MemberKey =
  | { readonly kind: "text"; readonly value: string }
  | { readonly kind: "number"; readonly value: ExactRational }
  | { readonly kind: "symbol"; readonly declaration: DefId }
  | { readonly kind: "private"; readonly owner: DefId; readonly name: string };

export type IntrinsicMemberOrigin = "global-this" | "undefined";

export type MemberOrigin =
  | { readonly kind: "declared"; readonly declaration: DefId }
  | { readonly kind: "class-prototype"; readonly owner: DefId }
  | { readonly kind: "intrinsic"; readonly symbol: IntrinsicMemberOrigin }
  | { readonly kind: "source-member"; readonly occurrence: NodeRef }
  | { readonly kind: "spread"; readonly owner: SourceNodeRef; readonly key: MemberKey }
  | { readonly kind: "mapped"; readonly owner: SourceNodeRef; readonly key: MemberKey };

export interface MemberStorageSelection {
  readonly key: MemberKey;
  readonly origins: readonly MemberOrigin[];
  readonly selectedDeclarations: readonly DefId[];
  readonly primary: DefId | null;
  readonly bindings: BindingVector;
}

export interface MemberInventoryEntry {
  readonly key: MemberKey;
  readonly origins: readonly MemberOrigin[];
  readonly readOrigins: readonly MemberOrigin[];
  readonly writeOrigins: readonly MemberOrigin[];
  readonly kind: "property" | "method" | "accessor";
  readonly optional: boolean;
  readonly readonly: boolean;
}

export interface Member extends MemberInventoryEntry {
  readonly read: TyId | null;
  readonly write: TyId | null;
}

export interface IndexInventoryEntry {
  readonly origin: SourceNodeRef;
  readonly key: TyId;
  readonly readonly: boolean;
}

export interface IndexSignature extends IndexInventoryEntry {
  readonly read: TyId;
  readonly write: TyId | null;
}

export type NativeResultLocation = "byref-readonly" | "byref-readwrite";
export type NativeArgumentPassing = NativeResultLocation | "byref-writeonly-must-init";
export type PlacePassingMode = NativeArgumentPassing | "borrow-shared" | "borrow-mut";
export type PassingMode = "by-value" | PlacePassingMode | "move";

export type SignatureParameter = {
  readonly type: TyId;
} & ({
  readonly declaration: DefId;
  readonly kind: "required" | "optional" | "default" | "rest";
  readonly passing: PassingMode;
  readonly initializer: BodyId | null;
  readonly acceptsOmission: boolean;
} | {
  readonly declaration: null;
  readonly kind: "required";
  readonly passing: "by-value";
  readonly initializer: null;
  readonly acceptsOmission: false;
});

export interface Signature {
  readonly id: SigId;
  readonly declaration: DefId | null;
  readonly owner: SourceNodeRef | null;
  readonly composition: { readonly kind: "union" | "intersection"; readonly signatures: readonly SigId[] } | null;
  readonly kind: "call" | "construct";
  readonly typeParameters: readonly TypeParameter[];
  readonly receiver: TyId | null;
  readonly parameters: readonly SignatureParameter[];
  readonly result: TyId;
}

export interface SignatureInput {
  readonly declaration: DefId | null;
  readonly owner: SourceNodeRef | null;
  readonly composition: { readonly kind: "union" | "intersection"; readonly signatures: readonly SigId[] } | null;
  readonly kind: "call" | "construct";
  readonly typeParameters: readonly TypeParameter[];
  readonly receiver: TyId | null;
  readonly parameters: readonly SignatureParameter[];
  readonly result: TyId;
}

export interface TupleElement {
  readonly kind: "required" | "optional" | "rest" | "variadic";
  readonly type: TyId;
  readonly declaration: DefId | null;
}

export interface ConstructionDefinition {
  readonly occurrence: NodeRef;
  readonly captures: readonly LocalRef[];
}

export interface SumFamily {
  readonly origin: "authored" | "inferred";
  readonly component: TypeComponent;
  readonly parameters: readonly DefId[];
  readonly roles: readonly SumArmRole[];
}

export type ComponentSelector =
  | { readonly kind: "class-value" }
  | { readonly kind: "construction-argument"; readonly definition: ConstructionDefinition; readonly index: number }
  | { readonly kind: "optional-value" }
  | { readonly kind: "array-element" }
  | { readonly kind: "tuple-element"; readonly index: number }
  | { readonly kind: "union-member" | "argument-place" | "parameter-place"; readonly index: number }
  | { readonly kind: "intersection-member"; readonly index: number }
  | { readonly kind: "intersection-result" }
  | { readonly kind: "argument-tail" | "parameter-tail"; readonly start: number }
  | { readonly kind: "member"; readonly origin: MemberOrigin }
  | { readonly kind: "index-key" | "index-value"; readonly origin: SourceNodeRef; readonly key: TyId }
  | { readonly kind: "projection-source" }
  | { readonly kind: "parameter"; readonly signature: SigId; readonly index: number }
  | { readonly kind: "receiver"; readonly signature: SigId }
  | { readonly kind: "signature-tail"; readonly signature: SigId; readonly start: number; readonly readonly: boolean }
  | { readonly kind: "tuple-slice"; readonly start: number; readonly endCount: number; readonly readonly: boolean }
  | { readonly kind: "result"; readonly signature: SigId }
  | { readonly kind: "type-argument"; readonly declaration: DefId; readonly index: number }
  | { readonly kind: "sum-arm"; readonly family: SumFamily; readonly index: number }
  | { readonly kind: "awaited" };

export interface TypeComponent {
  readonly root: SourceNodeRef;
  readonly path: readonly ComponentSelector[];
}

export interface TypeProductionRequest {
  readonly component: TypeComponent;
  readonly bindings: BindingVector;
}

export type TypeProjection =
  | { readonly kind: "awaited" }
  | { readonly kind: "keyof" }
  | { readonly kind: "indexed"; readonly index: TyId }
  | { readonly kind: "substitution"; readonly constraint: TyId }
  | { readonly kind: "conditional"; readonly extends: TyId; readonly whenTrue: TyId; readonly whenFalse: TyId;
      readonly distributive: boolean; readonly inferParameters: readonly DefId[] }
  | { readonly kind: "mapped"; readonly parameter: DefId; readonly remap: TyId | null; readonly value: TyId;
      readonly readonly: "preserve" | "add" | "remove"; readonly optional: "preserve" | "add" | "remove" }
  | { readonly kind: "component"; readonly component: TypeComponent };

export interface FixedExtent {
  readonly length: bigint;
  readonly runtimeBase: "number" | "bigint";
}

export type DeclaredFacet = "instance" | "value";

export type TypeTerm =
  | { readonly kind: "primitive"; readonly primitive: NativePrimitive }
  | { readonly kind: "template-literal"; readonly head: string;
      readonly spans: readonly { readonly type: TyId; readonly tail: string }[] }
  | { readonly kind: "string" }
  | { readonly kind: "intrinsic"; readonly intrinsic: Intrinsic }
  | { readonly kind: "literal"; readonly value: LiteralTypeValue; readonly base: TyId }
  | { readonly kind: "union"; readonly members: readonly TyId[] }
  | { readonly kind: "intersection"; readonly members: readonly TyId[] }
  | { readonly kind: "optional"; readonly value: TyId }
  | { readonly kind: "array"; readonly element: TyId; readonly readonly: boolean }
  | { readonly kind: "tuple"; readonly elements: readonly TupleElement[]; readonly readonly: boolean }
  | { readonly kind: "fixed-array"; readonly element: TyId; readonly extent: FixedExtent }
  | { readonly kind: "pointer"; readonly pointee: TyId; readonly mutability: "readwrite" }
  | { readonly kind: "shape"; readonly members: readonly Member[]; readonly indexes: readonly IndexSignature[];
      readonly calls: readonly SigId[]; readonly constructs: readonly SigId[] }
  | { readonly kind: "callable"; readonly calls: readonly SigId[]; readonly constructs: readonly SigId[] }
  | { readonly kind: "source-environment"; readonly members: readonly MemberInventoryEntry[] }
  | { readonly kind: "declared"; readonly definition: DefId; readonly arguments: readonly TyId[];
      readonly facet: DeclaredFacet; readonly extent: FixedExtent | null }
  | { readonly kind: "merged-interface"; readonly definitions: readonly DefId[]; readonly arguments: readonly TyId[] }
  | { readonly kind: "alias-application"; readonly declaration: DefId; readonly arguments: readonly TyId[] }
  | { readonly kind: "construction-reference"; readonly definition: ConstructionDefinition; readonly arguments: readonly TyId[] }
  | { readonly kind: "enum"; readonly definition: DefId }
  | { readonly kind: "param"; readonly parameter: DefId }
  | { readonly kind: "merged-parameter"; readonly parameters: readonly DefId[] }
  | { readonly kind: "self"; readonly owner: DefId }
  | { readonly kind: "projection"; readonly source: TyId; readonly projection: TypeProjection }
  | { readonly kind: "open"; readonly group: GroupId; readonly variable: number }
  | { readonly kind: "error" };

export type SourceCategory =
  | "number" | "bigint" | "boolean" | "string" | "symbol" | "absence" | "object" | "callable";

export type CategoryEvidence =
  | { readonly kind: "known"; readonly category: SourceCategory }
  | { readonly kind: "parameter"; readonly declaration: DefId }
  | { readonly kind: "choice"; readonly alternatives: readonly CategoryEvidence[] }
  | { readonly kind: "dynamic" };

export interface NumericEvidence {
  readonly producer: NodeRef;
  readonly kind: "literal" | "declared" | "operation" | "application" | "immutable-read";
  readonly category: CategoryEvidence;
  readonly authored: LiteralValue | null;
}

export interface SumArmRole {
  readonly authoredIndex: number;
  readonly component: SourceNodeRef;
  readonly member: TyId;
}

export interface SumEvidence {
  readonly kind: "authored" | "inferred";
  readonly component: SourceNodeRef;
  readonly bindings: BindingVector;
  readonly arms: readonly SumArmRole[];
}

export type PointerEvidence =
  | { readonly kind: "raw-address" }
  | { readonly kind: "typed-location"; readonly pointee: TyId; readonly mutability: "readonly" | "readwrite" | "unspecified" }
  | { readonly kind: "native-pointer"; readonly declaration: DefId }
  | { readonly kind: "function-pointer"; readonly declaration: DefId;
      readonly parameters: readonly TyId[]; readonly result: TyId; readonly abi: readonly string[] };

export interface TypeEvidence {
  readonly type: TyId;
  readonly component: SourceNodeRef;
  readonly category: CategoryEvidence;
  readonly numeric: NumericEvidence | null;
  readonly sum: SumEvidence | null;
  readonly nominal: DefId | null;
  readonly pointer: PointerEvidence | null;
}

export interface TypeTable {
  readonly terms: readonly TypeTerm[];
  readonly signatures: readonly Signature[];
}

export interface AccessorCorrespondence {
  readonly origin: MemberOrigin;
  readonly getter: DefId | null;
  readonly setter: DefId | null;
}

export interface ConstructorCorrespondence {
  readonly signature: SigId;
  readonly declaration: DefId | null;
  readonly body: BodyId | null;
}

export interface MemberInventory {
  readonly receiver: TyId;
  readonly members: readonly MemberInventoryEntry[];
  readonly indexes: readonly IndexInventoryEntry[];
  readonly calls: readonly SigId[];
  readonly constructs: readonly SigId[];
  readonly accessors: readonly AccessorCorrespondence[];
  readonly constructors: readonly ConstructorCorrespondence[];
  readonly completeness:
    | { readonly kind: "complete" }
    | { readonly kind: "open"; readonly reasons: readonly [MemberUnavailableReason, ...MemberUnavailableReason[]] };
}

export type MemberTypeAccess = "read" | "write" | "read-write";

export type DeclaredMemberArms =
  | { readonly access: "read"; readonly read: DefId }
  | { readonly access: "write"; readonly write: DefId }
  | { readonly access: "read-write"; readonly read: DefId; readonly write: DefId };

export interface CheckedMemberSelector {
  readonly kind: "checked-selection";
  readonly occurrence: NodeRef;
  readonly receiver: NodeRef;
  readonly declaration: DefId;
  readonly origin: Origin;
}

export interface MemberTypeRequest {
  readonly receiver: TyId;
  readonly member: number | CheckedMemberSelector;
  readonly access: MemberTypeAccess;
}

export type CheckedMemberRead = MemberTypeRequest & { readonly member: CheckedMemberSelector; readonly access: "read" };

export type MemberInventoryRequest = TyId | CheckedMemberRead;

export type MemberTypes =
  | { readonly access: "read"; readonly read: TyId | null }
  | { readonly access: "write"; readonly write: TyId | null }
  | { readonly access: "read-write"; readonly read: TyId | null; readonly write: TyId | null };

export type SourceObjectHolding = {
  readonly declaration: DefId;
  readonly receiver: TyId;
} & (
  | { readonly kind: "local"; readonly local: LocalRef }
  | { readonly kind: "class-receiver"; readonly at: NodeRef }
  | { readonly kind: "application-result"; readonly at: NodeRef }
);

export type SourceObjectField = SourceObjectHolding & {
  readonly container: "structural" | "nominal";
  readonly occurrence: NodeRef;
  readonly field: DefId;
  readonly inheritedFrom?: DefId;
  readonly parent: SourceObjectField | null;
  readonly requiredReference: TyId | null;
  readonly presence: SourceObjectFieldPresence | null;
  readonly initialization?: { readonly read: TyId | null; readonly write: TyId };
};

export interface SourceObjectFieldPresence {
  readonly storage: TyId;
  readonly present: TyId;
}

export interface ReferenceArgumentView {
  readonly caller: TyId;
  readonly formal: TyId;
  readonly fields: readonly ReferenceArgumentField[];
}

export interface ReferenceArgumentField {
  readonly parent: number | null;
  readonly caller: DefId;
  readonly formal: DefId;
  readonly callerType: TyId;
  readonly formalType: TyId;
}

export type MemberUnavailableReason =
  | { readonly kind: "parameter"; readonly parameter: DefId }
  | { readonly kind: "dynamic" }
  | { readonly kind: "missing-checker-inventory"; readonly owner: SourceNodeRef };

export type MemberLookup =
  | { readonly kind: "member"; readonly member: Member }
  | { readonly kind: "absent" }
  | { readonly kind: "unavailable"; readonly receiver: TyId;
      readonly reasons: readonly [MemberUnavailableReason, ...MemberUnavailableReason[]] };
