import type { ErrorValue, Result, UnitRequest, UnitResult } from "../diag/contract.js";
import type { AnalyzeBodyRound, BodyRoundEnvironment } from "../analyses/body/contract.js";
import type { AnalyzeStorageUse } from "../analyses/liveness/contract.js";
import type { CallerRefusal, DataflowAccount, DataflowResult, DataflowStop } from "../dataflow/contract.js";
import type { BodyId, DefId, ItemNodeRef, LocalRef, NodeRef, SigId, SourceNodeRef } from "../ids/contract.js";
import type { BindingScope, BodyInstance, DeclaredExecution, Execution, ReachedClass, ReachedCode, Signature, SignatureOf } from "../ir-types/contract.js";
import type { CallExpression, ElementAccessExpression, ForOfStatement, MethodDeclaration, PropertyAccessExpression } from "../ir-hir/contract.js";
import type { ResolvedCallee, TirAccessorApplication, TirBody, TirClassConstruction, TirIndirectApplication, TirVirtualApplication, TypedOperation, TypedPhase } from "../ir-tir/contract.js";
import type { MirBody } from "../ir-mir/contract.js";
import type { AdmittedNativeGuarantee, NativeExportAssociation } from "../libraries/contract.js";
import type { AppliedIteratorCall, IteratorCallDecision, IteratorReadDecision, ParameterMapping } from "../ir-infer/contract.js";
import type { IteratorReadRole } from "../ir-types/contract.js";
import type {
  DeclaredCellInventory, ParameterSlot, Summary, SummaryRelations,
  DependencyInventory, RequiredOperations, SummaryKey, SummaryAnswer, ExecutionDispatchAt, ExecutionEntryPlacementAt,
} from "../ir-facts/contract.js";

export interface SummaryLimits {
  readonly maximumIterationsPerComponent: number;
  readonly maximumComponentSize: number;
}

export type DeclaredParameterTransport =
  | { readonly kind: "ordinary" | "bound-method"; readonly parameters: readonly ParameterMapping[] }
  | { readonly kind: "iterator"; readonly application: AppliedIteratorCall }
  | { readonly kind: "getter"; readonly receiver: "static" | "physical" }
  | { readonly kind: "setter"; readonly receiver: "static" | "physical" };

export interface DeclaredSummaryDeps {
  readonly account: DataflowAccount;
  readonly signature: Signature;
  readonly transport: DeclaredParameterTransport;
  readonly source: SourceNodeRef;
  readonly callables: readonly { readonly slot: ParameterSlot; readonly signatures: readonly [SigId, ...SigId[]] }[];
}

export type DeclaredSummaryInput = { readonly execution: DeclaredExecution } & (
  | { readonly kind: "native"; readonly guarantee: AdmittedNativeGuarantee;
      readonly associations: readonly NativeExportAssociation[]; readonly cells: DeclaredCellInventory;
      readonly relations: SummaryRelations }
  | { readonly kind: "unknown"; readonly scope: BindingScope; readonly bindingDependent: boolean; readonly suspends: boolean }
);

export type BindDeclaredSummary = (deps: DeclaredSummaryDeps, input: DeclaredSummaryInput) => DataflowResult<Result<Summary>>;

export interface ComponentDeps {
  readonly account: DataflowAccount;
  readonly maximumComponentSize: number;
  readonly componentRefusal: CallerRefusal;
}

export type ComponentsOf = (deps: ComponentDeps, input: RequiredOperations) => DataflowResult<DependencyInventory>;

export interface DependencyDeps {
  readonly account: DataflowAccount;
  readonly signatureOf: SignatureOf;
  readonly callableEntriesAt: (at: NodeRef, definition: DefId) => readonly SummaryKey[] | null;
  readonly testedClass: (target: ItemNodeRef) => DataflowStop | null;
  readonly allocatedClass: (construction: TirClassConstruction) => DataflowStop | null;
  readonly literalMethodAt: (at: NodeRef, method: MethodDeclaration<TypedPhase>) => DataflowResult<SummaryKey | null>;
  readonly calleeAt: (at: NodeRef, callee: ResolvedCallee, call: CallExpression<TypedPhase> | null) => SummaryKey | null;
  readonly capturesOf: (body: BodyId) => readonly LocalRef[] | null;
  readonly iteratorAt: (at: NodeRef, loop: ForOfStatement<TypedPhase>, acquire: IteratorCallDecision) => DataflowResult<{
    readonly acquisition: SummaryKey;
    readonly onIterator: (role: "next" | "close", application: IteratorCallDecision) => DataflowResult<SummaryKey>;
    readonly onResult: (position: number, decision: IteratorReadDecision) => DataflowResult<{ readonly role: IteratorReadRole; readonly target: SummaryKey } | null>;
  }>;
  readonly accessorAt: (at: NodeRef, node: PropertyAccessExpression<TypedPhase> | ElementAccessExpression<TypedPhase>, role: "getter" | "setter",
    application: TirAccessorApplication, formalClassOf: (local: LocalRef) => ReachedClass | null) => DataflowResult<SummaryKey>;
  readonly virtualAt: (at: NodeRef, call: CallExpression<TypedPhase>, application: TirVirtualApplication,
    formalClassOf: (local: LocalRef) => ReachedClass | null) =>
    DataflowResult<SummaryKey>;
  readonly codeAt: (at: NodeRef, call: CallExpression<TypedPhase>, application: TirIndirectApplication, formal: ReachedCode | null) =>
    DataflowResult<Extract<SummaryKey, { readonly kind: "body" }> | null>;
  readonly initializerAt: (at: NodeRef, initializer: BodyId | { readonly instance: BodyInstance; readonly parameter: number;
    readonly callee: ResolvedCallee }) => SummaryKey | null;
  readonly operationEntriesAt: (at: NodeRef, operation: TypedOperation) => readonly SummaryKey[] | null;
}

export interface DependencyInput {
  readonly execution: Execution;
  readonly tir: TirBody;
}

export type DependenciesOf = (deps: DependencyDeps, input: DependencyInput) => DataflowResult<RequiredOperations>;

export interface ConvergenceDeps {
  readonly analyzeStorageUse: AnalyzeStorageUse;
  readonly analyzeBodyRound: AnalyzeBodyRound;
  readonly environment: BodyRoundEnvironment;
  readonly account: DataflowAccount;
  readonly dispatchAt: ExecutionDispatchAt | null;
  readonly entryPlacementAt: ExecutionEntryPlacementAt | null;
}

export interface ConvergenceMember {
  readonly execution: Execution;
  readonly mir: MirBody;
  readonly tir: TirBody;
  readonly unit: UnitRequest;
}

export interface StableSummary {
  readonly key: SummaryKey;
  readonly answer: SummaryAnswer;
}

export interface ConvergenceInput {
  readonly inventory: DependencyInventory;
  readonly component: number;
  readonly members: readonly ConvergenceMember[];
  readonly outside: readonly StableSummary[];
  readonly maximumIterations: number;
  readonly iterationRefusal: CallerRefusal;
}

export interface StableBody {
  readonly execution: Execution;
  readonly key: string;
  readonly identity: string;
  readonly result: UnitResult<Summary | ErrorValue>;
}

export type ConvergeComponent = (deps: ConvergenceDeps, input: ConvergenceInput) => DataflowResult<readonly StableBody[]>;
