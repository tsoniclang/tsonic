import type { CallerRefusal, DataflowAccount, DataflowResult } from "../../dataflow/contract.js";
import type { ErrorValue, UnitRef, UnitRequest, UnitResult } from "../../diag/contract.js";
import type { BodyId, DefId, ItemNodeRef, LocalRef, ModuleId, NodeId, NodeRef, Origin, SigId, SourceNodeRef, TyId } from "../../ids/contract.js";
import type { AnalysisLimits, DeclaredExecutionRole, ExecutionDispatchSelection, ExecutionStorageUse, ModuleStaticCellRef, ObservationFact, Summary, SummaryAnswer, SummaryKey, SummaryPosition } from "../../ir-facts/contract.js";
import type { MirBody, MirEntry } from "../../ir-mir/contract.js";
import type { ResolvedCallee, TirBody } from "../../ir-tir/contract.js";
import type { ArtifactBindings, BindingScope, BodyEntrySelection, BodyInstance, ConstantReference, ConstValue, Execution, ExecutionDispatchRole, MemberKey, NativeHoldingCarrier, ReceiverAccess, SelectedNativeFacts, SignatureOf, SourceObjectField, TypeOf, TypeTable } from "../../ir-types/contract.js";

export type ReadyEnumValueOf = (account: DataflowAccount, reference: Extract<ConstantReference, { readonly context: "enum-member" }>) => DataflowResult<ConstValue | null>;

export interface DispatchedCallResult {
  readonly dispatched: ExecutionDispatchSelection;
  readonly result: TyId;
}

export interface BodyRoundEnvironment {
  readonly types: TypeTable;
  readonly nativeFacts: SelectedNativeFacts;
  readonly mirBody: (instance: BodyInstance) => MirBody | null;
  readonly typeOf: TypeOf;
  readonly signatureOf: SignatureOf;
  readonly bindingScopeOf: (definition: DefId) => BindingScope | null;
  readonly staticModuleBindingsOf: (module: ModuleId) => ArtifactBindings | null;
  readonly staticTypeOf: (declaration: SourceNodeRef) => TyId | null;
  readonly sourceOriginOf: (account: DataflowAccount, reference: SourceNodeRef) => DataflowResult<Origin | null>;
  readonly initializerFieldKeyOf: (account: DataflowAccount, field: ItemNodeRef) => DataflowResult<MemberKey | null>;
  readonly authoredInstanceField: (account: DataflowAccount, definition: DefId, allocation: SourceNodeRef | null) =>
    DataflowResult<"instance" | "outside" | null>;
  readonly carrierHoldingOf: (account: DataflowAccount, carrier: NativeHoldingCarrier) => DataflowResult<ReceiverAccess | null>;
  readonly nativeNominalHoldingOf: ((account: DataflowAccount, definition: DefId) => DataflowResult<ReceiverAccess | null>) | null;
  readonly sourceObjectHolding: (account: DataflowAccount, instance: BodyInstance, local: LocalRef, storage: TyId) => DataflowResult<"reference" | "reference-optional" | null>;
  readonly sourceNominalHoldingOf: (account: DataflowAccount, type: TyId) => DataflowResult<"reference" | "reference-optional" | null>;
  readonly sourceCallResultOf: (account: DataflowAccount, callee: ResolvedCallee | DispatchedCallResult) => DataflowResult<"reference" | "reference-optional" | "handle" | null>;
  readonly sourceObjectFields: (account: DataflowAccount, body: BodyId) => DataflowResult<(node: NodeId) => DataflowResult<SourceObjectField | null>>;
  readonly observationOf: (account: DataflowAccount, instance: BodyInstance, at: NodeRef) => DataflowResult<ObservationFact | null>;
  readonly enumValueOf: ReadyEnumValueOf;
  readonly limits: AnalysisLimits;
}

export interface RoundLeast {
  readonly kind: "least";
  readonly execution: Execution;
  readonly signature: SigId;
  readonly entry: MirEntry;
}

export type RoundCallRead = SummaryAnswer | RoundLeast
  | { readonly kind: "prior-summary"; readonly summary: Summary }
  | { readonly kind: "prior-error"; readonly grounds: readonly [UnitRef, ...UnitRef[]] };

export interface BodyRoundDeps extends BodyRoundEnvironment {
  readonly summaryOf: (key: SummaryKey, admittedKey: string) => RoundCallRead;
  readonly declaredAt: (at: NodeRef, role: DeclaredExecutionRole) =>
    Extract<SummaryKey, { readonly kind: "declared" }> | null;
  readonly dispatchAt: (at: NodeRef, role: ExecutionDispatchRole) => DataflowResult<ExecutionDispatchSelection | null>;
  readonly entryPlacementAt: (at: NodeRef, entry: BodyEntrySelection) => DataflowResult<Execution | null>;
  readonly account: DataflowAccount;
  readonly unit: UnitRequest;
}

export interface BodyRoundInput extends ExecutionStorageUse {
  readonly execution: Execution;
  readonly mir: MirBody;
  readonly tir: TirBody;
}

export type BodyRoundResult = DataflowResult<UnitResult<Summary | ErrorValue>>;
export type AnalyzeBodyRound = (deps: BodyRoundDeps, input: BodyRoundInput) => BodyRoundResult;

export interface InitializationProofDeps {
  readonly summaryOf: (key: SummaryKey) => SummaryAnswer;
  readonly originOf: (reference: SourceNodeRef) => Origin | null;
  readonly originAt: (position: SummaryPosition) => Origin | null;
  readonly declarationOriginOf: (definition: DefId) => Origin | null;
  readonly maximumConditionAlternatives: number;
  readonly conditionRefusal: CallerRefusal;
  readonly account: DataflowAccount;
  readonly unit: UnitRequest;
}

export interface InitializationProofInput {
  readonly modules: readonly Execution[];
  readonly entries: readonly Execution[];
  readonly storage: readonly ModuleStaticCellRef[];
}

export interface InitializationProof {
  readonly modules: readonly Execution[];
  readonly entries: readonly Execution[];
}

export type ProveInitialization = (deps: InitializationProofDeps, input: InitializationProofInput) =>
  DataflowResult<UnitResult<InitializationProof | ErrorValue>>;
