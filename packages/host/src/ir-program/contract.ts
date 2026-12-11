import type { ConstId, DefId, ModuleId, NodeId, TyId } from "../ids/contract.js";
import type { BodyInstance, TypeInterner } from "../ir-types/contract.js";
import type { CheckedPhase, DefaultInitializerOwner, Expression } from "../ir-hir/contract.js";
import type { DeferredInvocation, EmbedInput, PlacedSignature, ReadyMemberSelection } from "../ir-infer/contract.js";
import type { CompletedConversionDecision, TirApplication, TirBody, TirChapterTree, TirReadyReadAdmission, TypedPhase } from "../ir-tir/contract.js";
import type { MirBody } from "../ir-mir/contract.js";
import type { ProgramWork } from "./work.js";
import type { DataflowAccount, DataflowResult, DataflowStop } from "../dataflow/contract.js";
import type { SpecializationLimits } from "./work-data.js";
import type { ProgramIndex } from "./data.js";

export interface PublishedLayoutValue {
  readonly constant: ConstId;
  readonly value: bigint;
}
export type { MirOperand } from "../ir-mir/contract.js";
export type { InstantiationLimits, SpecializationLimits } from "./work-data.js";

export type {
  ConstantRecord, DefinitionNode, ModuleRecord, NativeNominalRecord, PackageExport, PackageRecord, ProgramIndex, ProgramInitialization,
  ResolvedExternalEntry, SignatureRecord,
} from "./data.js";

export type PublishedBody = {
  readonly instance: BodyInstance;
  readonly tir: TirBody;
} & (
  | { readonly kind: "template" }
  | (({ readonly kind: "selected" } | { readonly kind: "declaration" }) & {
    readonly mir: MirBody;
    readonly inheritedMember?: DefId | null;
    readonly inferredResultMayBeAbsent?: true;
    readonly layoutValues: readonly [PublishedLayoutValue, ...PublishedLayoutValue[]] | null;
  })
);

export interface ModuleBodies {
  readonly module: ModuleId;
  readonly tree: TirChapterTree;
  readonly bodies: readonly PublishedBody[];
}

export interface HostProgram {
  readonly index: ProgramIndex;
  readonly modules: readonly ModuleBodies[];
}

export type TirSpecializationStop = DataflowStop | {
  readonly kind: "resource-limit";
  readonly dimension: "work" | "created-records" | "type-depth" | "type-visits" | "union-members" | "intersection-members";
  readonly maximum: number;
};
export type SpecializationWork = ProgramWork;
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
  types: TypeInterner, resources: SpecializationWork, evidence: TirSpecializationEvidence) =>
  { readonly kind: "complete"; readonly value: TirBody; readonly defaults: readonly TirDefaultOwner[]; readonly members: TirSpecializationMembers | null }
  | TirSpecializationStop;
export type CreateSpecializationWork = (limits: SpecializationLimits, account: DataflowAccount) => SpecializationWork;
export type CreateTirReadyReadAdmission = (account: DataflowAccount) => TirReadyReadAdmission<DataflowStop>;
