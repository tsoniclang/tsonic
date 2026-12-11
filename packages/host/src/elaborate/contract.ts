import type { Diagnostic, ErrorValue, Result, UnitRef, UnitRequest } from "../diag/contract.js";
import type { BodyId, DefId, ItemNodeRef, ModuleId, NodeId, NodeRef, Origin, SourceNodeRef, TyId } from "../ids/contract.js";
import type { ArtifactBindings, BindingScope, BodyInstance, ClassDescriptionOf, NominalDefinition, ReceiverAccess, SignatureOf, TypeOf, TypeInterner, TypePublicationWork } from "../ir-types/contract.js";
import type { CheckedClassQualifier, CheckedLayoutAlias, CheckedObjectLiteralOfMethod, CheckedOptionalPropertyStorageOf, CheckedPhase, CheckedTypingCut, CheckedTypingCuts, EnumMember, HirBindingViews, HirBody, HirNode } from "../ir-hir/contract.js";
import type { ApplicationDecision, ConstraintSet, FlowRole, NarrowedRefinement, OverloadResultInput, ReadyMemberSelection, RuleTable, SelectedEmbedding, Solution } from "../ir-infer/contract.js";
import type { CompletedConversionDecision, ForwardedFormalResult, ForwardedOverloadResult, StaticStorageOf, TirApplication, TirBody, TirBoundReceiver, TirDefaultInitializer, TypedPhase } from "../ir-tir/contract.js";

export interface ElaborateDeps<State> extends HirBindingViews {
  readonly cuts: CheckedTypingCuts;
  readonly types: TypeInterner;
  readonly typeWork: TypePublicationWork;

  readonly rules: RuleTable<State>;

  readonly typeOf: TypeOf;
  readonly signatureOf: SignatureOf;
  readonly nodeOf: (reference: SourceNodeRef) => HirNode | null;
  readonly memberSelectionOf: (reference: NodeRef) => ReadyMemberSelection | null;
  readonly bodyOf: (body: BodyId) => HirBody | null;
  readonly itemOf: (definition: DefId) => HirNode;
  readonly objectLiteralOfMethod: CheckedObjectLiteralOfMethod;
  readonly nominalOf: (definition: DefId) => NominalDefinition | null;
  readonly classDescriptionOf: ClassDescriptionOf;
  readonly nativeMethodHoldingOf: ((method: DefId, receiver: DefId) => ReceiverAccess | null) | null;
  readonly bindingScopeOf: (definition: DefId) => BindingScope;
  readonly staticStorageOf: StaticStorageOf;
  readonly enumValueTypeOf: (member: EnumMember<CheckedPhase>) => TyId | null;
  readonly optionalPropertyStorageOf: CheckedOptionalPropertyStorageOf;

  readonly checkerDiagnosticsOf: (module: ModuleId) => readonly Diagnostic[];
}

export type ElaborationCause =
  | { readonly kind: "form"; readonly cut: CheckedTypingCut }
  | { readonly kind: "inference"; readonly unit: UnitRef; readonly error: ErrorValue }
  | { readonly kind: "producer"; readonly refusal: Extract<Result<never>, { readonly kind: "refused" }> };

export interface ElaborationNoResult {
  readonly kind: "no-result";
  readonly instance: BodyInstance;
  readonly causes: readonly [ElaborationCause, ...ElaborationCause[]];
  readonly diagnostics: readonly Diagnostic[];
}

export type ElaborationChild = TirBody | ElaborationNoResult
  | { readonly kind: "checked"; readonly body: HirBody; readonly instance: BodyInstance;
      readonly onRequired: (complete: (ready: TirBody) => Result<void>) => Result<void> };

export interface ElaborateInput {
  readonly instance: BodyInstance;
  readonly scope: BindingScope;
  readonly body: HirBody;
  readonly layoutAlias: CheckedLayoutAlias | null;
  readonly constantExecution?: {
    readonly kind: "geometry" | "initializer";
    readonly admit: (work: number, records: number) => Extract<Result<never>, { readonly kind: "refused" }> | null;
    readonly initializerOf: (declaration: ItemNodeRef) => Result<BodyInstance | null>;
  };
  readonly typing: {
    readonly kind: "ready";
    readonly constraints: ConstraintSet;
    readonly solution: Solution;
    readonly template: TirBody | null;
  } | ElaborationNoResult;
  readonly nestedBodies: readonly ElaborationChild[];
  readonly initializers: readonly ElaborationChild[];
}

export interface ElaborationResultDemand {
  readonly kind: "result-demand";
  readonly caller: BodyInstance;
  readonly request: OverloadResultInput;
  readonly promised: TyId;
  readonly resume: (answer: Result<ForwardedOverloadResult>) => ElaborationResult;
}
export type ElaborationResult = Extract<Result<TirBody>, { readonly kind: "ok" }> | ElaborationNoResult | ElaborationResultDemand;
export type Elaborate = <State>(deps: ElaborateDeps<State>, input: ElaborateInput) => ElaborationResult;

export interface SelectedCallDeps {
  readonly signatureOf: SignatureOf;
  readonly typeWork: TypePublicationWork;
}

export interface SelectedCallOperands {
  readonly target: SelectedCallTarget;
  readonly argumentAt: (position: number) =>
    | { readonly kind: "value"; readonly expression: NodeId }
    | { readonly kind: "spread"; readonly expression: NodeId; readonly tuple: {
        readonly length: number; readonly typeAt: (position: number) => TyId | undefined;
      } | null }
    | undefined;
}

export type SelectedCallTarget =
  | { readonly kind: "ordinary"; readonly qualifier: CheckedClassQualifier | null; readonly forwarding?: ForwardedFormalResult }
  | { readonly kind: "indirect"; readonly operand: NodeId; readonly presence?: NarrowedRefinement }
  | TirBoundReceiver
  | { readonly kind: "virtual"; readonly node: NodeId; readonly carrier: TyId };

export type ElaborateSelectedCall = (deps: SelectedCallDeps, decision: ApplicationDecision, bindings: ArtifactBindings,
  operands: SelectedCallOperands, origin: Origin, unit: UnitRequest) => Result<TirApplication>;

export interface SelectedConversionDeps {
  readonly types: TypeInterner;
}

export type ElaborateSelectedConversion = (deps: SelectedConversionDeps,
  embedding: SelectedEmbedding, from: TyId, to: TyId, role: FlowRole,
  origin: Origin) => CompletedConversionDecision;

export interface DefaultAttachmentDeps {
  readonly signatureOf: SignatureOf;
}

export type AttachDefault = (deps: DefaultAttachmentDeps, owner: import("../ir-hir/contract.js").DefaultInitializerOwner<TypedPhase>,
  unopened: Extract<TirDefaultInitializer, { readonly kind: "checked-default" }>, ready: TirBody) => Result<void>;
