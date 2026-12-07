
import type {
  BlockId, BoundProducerId, DefId, KeyData, LayoutId, LocalId, MemoryFieldId, NodeId, NodeRef,
  OpenBoundaryId, OriginsId, PlaceId, ProducerId, ProjectionPathId, SigId, SourceNodeRef, TyId, ValueContextId,
} from "../ids/contract.js";
import type { ArtifactBindings, BindingScope, BindingVector, BodyEntry, BodyInstance, DeclarationRequest, Execution, ExecutionDispatchRole, MemberStorageSelection, PassingMode, ReferenceArgumentView } from "../ir-types/contract.js";
import type { MemberSelection, ResolvedCallee } from "../ir-tir/contract.js";

import type { DataflowAccount, DataflowResult, DataflowStop } from "../dataflow/contract.js";
import type { Condition, ConditionLimits } from "./conditions-data.js";
import type { MirPoint, SummaryKey } from "./relations-data.js";
import type { EscapeTarget, Summary, SummaryWrite } from "./summary-data.js";
import type { AppliedSummary, SummaryApplicationInput, SummaryApplicationLimits } from "./application-data.js";
import type { ExecutionDependencyReason } from "./dependency-data.js";
import type { BoundInitializationRow, InitializationApplicationInput, StaticInitializationCell, StaticInitializationEffect, SummaryPosition } from "./initialization-data.js";
export type { AppliedCallback, AppliedCell, AppliedContext, AppliedOriginsValue, AppliedProducerValue, AppliedSubject,
  AppliedSummary, AppliedWrite, SummaryApplicationInput, SummaryApplicationLimits, ValueEntryBinding } from "./application-data.js";
export type { CallbackExchange, CaptureEffect, EffectPaths, EscapeTarget, ParameterEffect, PointerBackingOperation,
  Summary, SummaryAnswer, SummaryBacking, SummaryCompletion, SummaryRelations, SummaryCompletionCell, SummaryRetention, SummaryWrite } from "./summary-data.js";
import type { ProducerRef, ProjectionPath, RelationalArena } from "./arena-data.js";
export type { BoundProducer, CallResultOrigin, CaptureBinding, CaptureLocation, CapturedValue, OpenBoundary, OpenBoundaryRef, Origins, OriginsRef, Producer, ProducerRef, Projection, ProjectionPath, RelationalArena, ValueArgument, ValueContext } from "./arena-data.js";
export type { Condition, ConditionLimits } from "./conditions-data.js";
export type { BoundProducerRef, MirPoint, ParameterSlot, RelationalOwner, RelationalSite, StoreEdge, SummaryKey } from "./relations-data.js";
export type { CreatedSlot, DeclaredCellInventory, LogicalCell, LogicalCellLifetime, LogicalCellOccurrence, LogicalCellRef, LogicalCellRow,
  ModuleStaticCellRef, ProjectedCell, ProjectedCellAnchor, ProjectedCellOccurrence, ProjectedCellProof, ProjectedCellSource,
  StableReference } from "./cells-data.js";
export type { FieldInputSubject, InitializationEvent, InitializationPoint, InitializationRow, InitializationTable, InitializationWitness, SummaryPosition } from "./initialization-data.js";
export type { BoundInitializationCell, BoundInitializationEvent, BoundInitializationRow, InitializationApplication,
  InitializationApplicationInput, InitializationBinding, StaticInitializationCell, StaticInitializationEffect, UnmetStaticNeed } from "./initialization-data.js";
export type { DeclaredExecutionRole, DependencyComponent, DependencyInventory, ExecutionDependency, RequiredOperations } from "./dependency-data.js";

export type ConditionOr = (left: Condition, right: Condition, limits: ConditionLimits) => DataflowResult<Condition>;
export type ConditionAnd = (left: Condition, right: Condition, limits: ConditionLimits) => DataflowResult<Condition>;
export type ConditionEquals = (left: Condition, right: Condition, limits: ConditionLimits) => DataflowResult<boolean>;
export type ConditionSubstitute = (condition: Condition, events: readonly Condition[], limits: ConditionLimits) => DataflowResult<Condition>;
export type BindInitialization = (input: InitializationApplicationInput, limits: ConditionLimits) => DataflowResult<readonly BoundInitializationRow[]>;
export type StaticInitializationOf = (summary: Summary, writtenOnEntry: (identity: string) => boolean,
  limits: ConditionLimits, phase: "module" | "external-entry") => DataflowResult<StaticInitializationEffect>;
export type StaticInitializationCellOf = (summary: Summary, position: number, account: DataflowAccount) => DataflowResult<StaticInitializationCell | null>;
export type StaticDeclarationKey = (declaration: DeclarationRequest, account: DataflowAccount) => DataflowResult<string>;
export type AdmitSummaryIdentity = (key: SummaryKey, account: DataflowAccount) => DataflowStop | null;
export type AdmitArtifactIdentity = (bindings: ArtifactBindings, account: DataflowAccount) => DataflowStop | null;
export type AdmitBindingIdentity = (bindings: BindingVector, account: DataflowAccount) => DataflowStop | null;
export type AdmitStorageIdentity = (member: MemberStorageSelection, account: DataflowAccount) => DataflowStop | null;
export type AdmitSelectionIdentity = (selection: MemberSelection, account: DataflowAccount) => DataflowStop | null;
export type FieldProjectionIdentityData = (member: MemberSelection) => KeyData;
export type CompareBoundActivations = (left: BoundActivation, leftInstance: string, leftTransport: string,
  right: BoundActivation, rightInstance: string, rightTransport: string) => number;

export interface AnalysisLimits {
  readonly maximumProjectionDepth: number;
  readonly maximumOriginAlternatives: number;
  readonly maximumConditionAlternatives: number;
  readonly maximumRelationalRecordsPerBody: number;
  readonly maximumRelationalReferencesPerBody: number;
}

export interface SuspensionLiveEdge {
  readonly block: BlockId;
  readonly role: "resume" | "return" | "unwind";
  readonly target: BlockId;
  readonly destination: PlaceId | null;
  readonly liveWords: ArrayLike<number>;
}

export interface ExecutionStorageUse {
  readonly suspensionEdges: readonly SuspensionLiveEdge[];
}

export interface InitializationFact {
  readonly node: NodeId;
  readonly place: PlaceId;
  readonly assigned: boolean;
}

export interface InitializationFacts {
  readonly reads: readonly InitializationFact[];
}

export interface CallFieldBindings {
  readonly lexical: BindingVector;
  readonly scopeOf: (definition: DefId) => BindingScope | null;
}

export type ProjectCallFields = (account: DataflowAccount, paths: readonly ProjectionPath[], path: ProjectionPathId,
  view: ReferenceArgumentView | null, bindings: CallFieldBindings,
  apply: (field: MemberSelection) => DataflowStop | null) => DataflowResult<boolean>;

export interface ReadOriginsFact {
  readonly node: NodeId;
  readonly place: PlaceId;
  readonly origins: OriginsId;
}

export interface PointPlaceOrigins {
  readonly point: MirPoint;
  readonly place: PlaceId;
  readonly origins: OriginsId;
}

export interface SubjectOriginsFact {
  readonly node: NodeId;
  readonly role: "input" | "value" | "member" | "return" | "receiver";
  readonly path: ProjectionPathId | null;
  readonly origins: OriginsId;
}

export interface WrittenOrigins {
  readonly source: NodeRef | null;
  readonly origins: OriginsId;
  readonly reason: WrittenOriginsReason | null;
}

export interface WrittenOriginsReason {
  readonly kind: "value-source-unproven";
  readonly detail: string;
}

// A write and an escape are executed operations: identified and ordered by position, with the node as the source
// occurrence (S2-23).
export interface WriteFact {
  readonly point: MirPoint;
  readonly node: NodeId;
  readonly operation: "initialization" | "mutation";
  readonly destination: "binding" | "member" | "element" | "pointer";
  readonly targets: readonly BoundProducerId[];
  readonly owner: BoundProducerId | null;
  readonly values: readonly WrittenOrigins[];
  readonly boundaries: readonly OpenBoundaryId[];
}

export interface EscapeFact {
  readonly point: MirPoint;
  readonly node: NodeId;
  readonly producer: ProducerId;
  readonly target: EscapeTarget;
}

export type ArgumentTransport = {
  readonly parameter: DefId;
  readonly parameterIndex: number;
  readonly formal: ProducerRef;
} & ({ readonly kind: "omitted" } | {
  readonly kind: "provided";
  readonly authoredIndex: number;
  readonly repeated: boolean;
  readonly passing: PassingMode;
  readonly actual: OriginsId;
  readonly projection: ProjectionPathId | null;
});

export type SummaryIdentity = (key: SummaryKey) => string;
export type DependencyReasonData = (role: ExecutionDependencyReason) => KeyData;
export type SummaryPositionKey = (at: SummaryPosition) => string;
export type EscapeTargetKey = (target: EscapeTarget, account: DataflowAccount) => DataflowResult<string>;

export interface InvocationAlternative {
  readonly resolution: ResolvedCallee;
  readonly context: ValueContextId;
  readonly arguments: readonly ArgumentTransport[];
  readonly result: OriginsId;
  readonly thrown: OriginsId;
  readonly summary: SummaryKey;
}

export interface InvocationFact {
  readonly node: NodeId;
  readonly point: MirPoint;
  readonly kind: "call" | "construct" | "getter" | "setter" | "native-callback";
  readonly alternatives: readonly InvocationAlternative[];
  readonly boundaries: readonly OpenBoundaryId[];
}


export interface BoundActivation {
  readonly node: NodeId;
  readonly point: MirPoint;
  readonly activation: BodyInstance;
  readonly context: ValueContextId;
  readonly caller: ValueContextId | null;
  readonly entry: ArgumentTransport | null;
}

export interface ValueFrontier {
  readonly node: NodeId;
  readonly kind: "boundary" | "origin";
  readonly subject: ProducerId;
  readonly context: ValueContextId;
}


// What each storage cell holds at each finite exit, in terms of what it held at entry; the normal and the unwinding exit
// are distinct (COMPONENTS §10.2 Origins; COMMON-DATA §8).
export interface ExitContents {
  readonly onReturn: readonly SummaryWrite[];
  readonly onUnwind: readonly SummaryWrite[];
}

export interface OriginFacts {
  readonly points: readonly PointPlaceOrigins[];
  readonly reads: readonly ReadOriginsFact[];
  readonly subjects: readonly SubjectOriginsFact[];
  readonly writes: readonly WriteFact[];
  readonly escapes: readonly EscapeFact[];
  readonly invocations: readonly InvocationFact[];
  readonly activations: readonly BoundActivation[];
  readonly frontiers: readonly ValueFrontier[];
  readonly exitContents: ExitContents;
}


export interface RetentionFact {
  readonly source: ProducerId;
  readonly into: EscapeTarget;
}

export interface SuspensionValue {
  readonly local: LocalId;
  readonly origins: OriginsId;
  readonly retention: readonly RetentionFact[];
  readonly continuations: readonly ("resume" | "return" | "unwind")[];
}

export interface SuspensionFact {
  readonly block: BlockId;
  readonly node: NodeId;
  readonly kind: "await" | "yield" | "delegate";
  readonly continuations: readonly ("resume" | "return" | "unwind")[];
  readonly values: readonly SuspensionValue[];
}

export interface SuspensionFacts {
  readonly suspensions: readonly SuspensionFact[];
}



export interface MetadataKey {
  readonly definition: DefId;
  readonly bindings: ArtifactBindings;
}

export interface MetadataLayoutRef {
  readonly metadata: MetadataKey;
  readonly layout: LayoutId;
}

export interface MetadataFieldRef {
  readonly metadata: MetadataKey;
  readonly field: MemoryFieldId;
}

export type MemoryLayout = {
  readonly id: LayoutId;
  readonly occurrence: SourceNodeRef;
  readonly source: TyId;
  readonly dataLayout: DefId;
  readonly byteSize: bigint;
  readonly byteAlignment: bigint;
  readonly stride: bigint;
} & (
  | { readonly kind: "value"; readonly fields: readonly MemoryFieldId[] }
  | { readonly kind: "array"; readonly length: bigint; readonly runtimeBase: "number" | "bigint";
      readonly element: LayoutId }
);

export interface MemoryField {
  readonly id: MemoryFieldId;
  readonly occurrence: SourceNodeRef;
  readonly owner: TyId;
  readonly selector: SourceNodeRef;
  readonly selection: SourceNodeRef;
  readonly member: MemberStorageSelection;
  readonly value: TyId;
  readonly layout: LayoutId;
  readonly byteOffset: bigint;
  readonly byteAlignment: bigint;
}

export type MetadataRecord = { readonly key: MetadataKey } & (
  | { readonly kind: "data-layout"; readonly occurrence: SourceNodeRef; readonly fingerprint: string;
      readonly byteOrder: "little" | "big"; readonly addressWidth: 32 | 64 }
  | { readonly kind: "memory-layout"; readonly root: LayoutId;
      readonly layouts: readonly MemoryLayout[]; readonly fields: readonly MemoryField[] }
  | { readonly kind: "memory-field"; readonly root: MemoryFieldId;
      readonly layouts: readonly MemoryLayout[]; readonly fields: readonly MemoryField[] }
);

export interface ObservationFact {
  readonly node: NodeId;
  readonly operation: "size" | "alignment" | "stride" | "field-offset";
  readonly operand: NodeRef;
  readonly layout: MetadataLayoutRef;
  readonly field: MetadataFieldRef | null;
  readonly result: TyId;
  readonly value: bigint;
  readonly bindings: BindingVector;
}

export interface BodyObservations {
  readonly instance: BodyInstance;
  readonly rows: readonly ObservationFact[];
}


export interface ExecutionValues {
  readonly execution: Execution;
  readonly arena: RelationalArena;
  readonly origins: OriginFacts;
}

export interface BodyFacts extends ExecutionValues {
  readonly initialization: InitializationFacts;
  readonly suspension: SuspensionFacts;
}

export interface ExecutionDispatchSelection {
  readonly target: SummaryKey;
  readonly signature: SigId;
}
export type ExecutionDispatchAt = (account: DataflowAccount, execution: Execution, at: NodeRef,
  role: ExecutionDispatchRole) => DataflowResult<ExecutionDispatchSelection | null>;
export type ExecutionEntryPlacementAt = (account: DataflowAccount, execution: Execution, at: NodeRef,
  entry: BodyEntry) => DataflowResult<Execution | null>;
export type ApplySummary = (input: SummaryApplicationInput, limits: SummaryApplicationLimits) => DataflowResult<AppliedSummary>;
export type SummaryEquals = (left: Summary, right: Summary, account: DataflowAccount) => DataflowResult<boolean>;
