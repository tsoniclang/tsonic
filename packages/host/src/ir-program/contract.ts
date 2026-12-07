import type { ModuleId, NodeId, TyId } from "../ids/contract.js";
import type { BodyInstance, TypeInterner } from "../ir-types/contract.js";
import type { CheckedPhase, DefaultInitializerOwner, Expression, HirCallableFamily } from "../ir-hir/contract.js";
import type { DeferredInvocation, EmbedInput, PlacedSignature, ReadyMemberSelection } from "../ir-infer/contract.js";
import type { CompletedConversionDecision, TirApplication, TirBody, TirChapterTree, TirReadyReadAdmission, TypedPhase } from "../ir-tir/contract.js";
import type { MirBody } from "../ir-mir/contract.js";
import type { BodyFacts, BodyObservations } from "../ir-facts/contract.js";
import type { ProgramWork } from "./work.js";
import type { DataflowAccount, DataflowResult, DataflowStop } from "../dataflow/contract.js";
import type { ProgramVerificationLimits } from "./work-data.js";
import type { ProgramIndex } from "./data.js";
export type { InstantiationLimits, ProgramVerificationLimits } from "./work-data.js";

export type {
  BodyRecord, ConstantRecord, DefinitionNode, ModuleRecord, PackageExport, PackageRecord, ProgramIndex, ProgramInitialization,
  ResolvedExternalEntry, SignatureRecord, SupportedProgramSchema,
} from "./data.js";

export type PublishedBody = {
  readonly instance: BodyInstance;
  readonly tir: TirBody;
} & (
  | { readonly kind: "template" }
  | { readonly kind: "selected"; readonly mir: MirBody; readonly observations: BodyObservations;
      readonly facts: readonly BodyFacts[] }
);

export interface ModuleBodies {
  readonly module: ModuleId;
  readonly tree: TirChapterTree;
  readonly callableFamilies: readonly HirCallableFamily[];
  readonly bodies: readonly PublishedBody[];
}

export interface HostProgram {
  readonly index: ProgramIndex;
  readonly modules: readonly ModuleBodies[];
}

export type TirSpecializationStop = DataflowStop | {
  readonly kind: "resource-limit";
  readonly dimension: "binding-vectors" | "work" | "created-records" | "type-depth" | "type-visits" | "union-members" | "intersection-members";
  readonly maximum: number;
};
export type ProgramVerificationWork = ProgramWork;
export type TirSpecializationPlacement =
  | { readonly kind: "endpoint"; readonly template: PlacedSignature; readonly selected: PlacedSignature }
  | { readonly kind: "execution"; readonly template: PlacedSignature };
export type ReplayTirCandidate = (invocation: Extract<DeferredInvocation, { readonly rule: "candidate" | "authored-candidate" }>,
  result: TyId) => DataflowResult<TirApplication>;
export type ReplayTirEmbedding = (input: EmbedInput, result: TyId) => DataflowResult<CompletedConversionDecision>;
export type TirDefaultOwner = DefaultInitializerOwner<TypedPhase>;
export type ReadSpecializationDefault = (owner: TirDefaultOwner) => DataflowResult<Expression<CheckedPhase>>;
export interface TirSpecializationMembers {
  readonly size: number;
  readonly get: (node: NodeId) => ReadyMemberSelection | undefined;
  readonly entries: () => IterableIterator<readonly [NodeId, ReadyMemberSelection]>;
}
export interface TirSpecializationEvidence {
  readonly replay: ReplayTirCandidate;
  readonly embedding: ReplayTirEmbedding;
  readonly checkedDefaultOf: ReadSpecializationDefault;
  readonly members: TirSpecializationMembers | null;
}
export type SpecializeTir = (template: TirBody, instance: BodyInstance, placement: TirSpecializationPlacement,
  types: TypeInterner, resources: ProgramVerificationWork, evidence: TirSpecializationEvidence) =>
  { readonly kind: "complete"; readonly value: TirBody; readonly defaults: readonly TirDefaultOwner[]; readonly members: TirSpecializationMembers | null }
  | TirSpecializationStop;
export type CreateProgramVerificationWork = (limits: ProgramVerificationLimits, account: DataflowAccount) => ProgramVerificationWork;
export type CreateTirReadyReadAdmission = (account: DataflowAccount) => TirReadyReadAdmission<DataflowStop>;
