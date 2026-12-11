import type { DataflowLimits } from "../dataflow/contract.js";
import type { MemberQualificationDeps } from "../decls/contract.js";
import type { Diagnostic } from "../diag/contract.js";
import type { BodyId, DefId, ModuleId, NodeId, SourceNodeRef } from "../ids/contract.js";
import type { CheckedClassStaticField, CheckedPhase, CheckedSourceObjectFields, CheckedSourceObjectRead, CheckedTypingCuts, Declaration, HirBindingViews, HirBody, HirCallableFamilyMember, HirModuleBinding, HirNode } from "../ir-hir/contract.js";
import { checkedClassStaticFieldOf, checkedSourceObjectFieldsOf } from "../ir-hir/index.js";
import type { InferDeps, InferenceLimits, StructuralTypingCuts } from "../infer/contract.js";
import type { MemberRuleContinuation, RulesDeps } from "../rules/contract.js";
import type { BindingScope, TypePublicationWork } from "../ir-types/contract.js";
import { admitTypePublicationStep, readType } from "../ir-types/index.js";
import { pipelineWiring } from "./wiring.js";

export interface InferenceRun extends HirBindingViews {
  readonly declarations: MemberQualificationDeps<DefId>["declarations"];
  readonly declarationSourceOf: MemberQualificationDeps<DefId>["declarationSourceOf"];
  readonly structuralCuts: StructuralTypingCuts;
  readonly cuts: CheckedTypingCuts;
  readonly checkedNodeOf: (reference: SourceNodeRef) => HirNode | null;
  readonly checkedParentOf: InferDeps<never>["checkedParentOf"];
  readonly callableFamilyOf: (definition: DefId) => HirCallableFamilyMember | null;
  readonly nativeResultLocationOf?: InferDeps<never>["nativeResultLocationOf"];
  readonly nativeNominalHoldingOf: InferDeps<never>["nativeNominalHoldingOf"];
  readonly nativeFieldHoldingOf?: InferDeps<never>["nativeFieldHoldingOf"];
  readonly isNativeProperty: InferDeps<never>["isNativeProperty"];
  readonly checkerDiagnosticsOf: (module: ModuleId) => readonly Diagnostic[];
  readonly rules: RulesDeps;
  readonly hirBody: (body: BodyId) => HirBody;
  readonly itemOf: (definition: DefId) => Declaration<CheckedPhase>;
  readonly bindingScopeOf: (definition: DefId) => BindingScope;
  readonly bindings: readonly (readonly HirModuleBinding[])[];
  readonly limits: InferenceLimits;
  readonly graph: DataflowLimits;
  readonly typeWork: TypePublicationWork;
}

export function inferDepsOf(run: InferenceRun): InferDeps<MemberRuleContinuation> {
  const memberSources: MemberQualificationDeps<DefId> = { declarations: run.declarations, declarationSourceOf: run.declarationSourceOf,
    nodeOf: run.checkedNodeOf, protectionOf: definition => run.structuralCuts.declaration(definition) ? definition : null };
  let readers: Map<BodyId, CheckedSourceObjectFields> | null = null;
  let statics: Map<BodyId, Map<NodeId, CheckedClassStaticField>> | null = null;
  const read: CheckedSourceObjectRead = {
    bodyOf: run.hirBody, nodeOf: run.checkedNodeOf, itemOf: run.itemOf, bindingOf: run.bindingOf,
    typeOf: type => readType(run.rules.types, type), admit: (work, records) => admitTypePublicationStep(run.typeWork, work, records) === null,
  };
  const sourceFields: InferDeps<MemberRuleContinuation>["sourceFields"] = body => {
    if (admitTypePublicationStep(run.typeWork) !== null) return null;
    const previous = readers?.get(body);
    if (previous !== undefined) return previous;
    if (admitTypePublicationStep(run.typeWork, 0, readers === null ? 5 : 4) !== null) return null;
    const selected = checkedSourceObjectFieldsOf(run.hirBody(body), read);
    (readers ??= new Map()).set(body, selected);
    return selected;
  };
  const staticField: InferDeps<MemberRuleContinuation>["staticField"] = occurrence => {
    if (!read.admit(1 + occurrence.body.length, 0)) return null;
    const body = statics?.get(occurrence.body);
    const previous = body?.get(occurrence.node);
    if (previous !== undefined) return previous;
    const selected = checkedClassStaticFieldOf(occurrence, read);
    if (selected === null || !read.admit(1, statics === null ? 4 : body === undefined ? 3 : 1)) return null;
    const fields = body ?? new Map<NodeId, CheckedClassStaticField>();
    if (body === undefined) (statics ??= new Map()).set(occurrence.body, fields);
    fields.set(occurrence.node, selected);
    return selected;
  };
  return { structuralCuts: run.structuralCuts, cuts: run.cuts, checkedNodeOf: run.checkedNodeOf, checkedParentOf: run.checkedParentOf,
    callableFamilyOf: run.callableFamilyOf, hirBody: run.hirBody, itemOf: run.itemOf, bindings: run.bindings, bindingOf: run.bindingOf, checkerDiagnosticsOf: run.checkerDiagnosticsOf, rules: pipelineWiring.rules.createRuleTable(run.rules),
    sourceFields, readySourceField: occurrence => readers?.get(occurrence.body)?.ready(occurrence.node) ?? null,
    staticField, readyStaticField: occurrence => statics?.get(occurrence.body)?.get(occurrence.node) ?? null,
    bindingScopeOf: run.bindingScopeOf, nativeResultLocationOf: run.nativeResultLocationOf ?? null,
    nativeNominalHoldingOf: run.nativeNominalHoldingOf,
    nativeFieldHoldingOf: run.nativeFieldHoldingOf ?? null,
    isNativeProperty: run.isNativeProperty,
    objectFieldStorage: (receiver, field, unit) => pipelineWiring.decls.projectObjectFieldStorage(memberSources, receiver, field, unit),
    declaringMemberInstance: (receiver, declaring, origin, unit) => pipelineWiring.decls.declaringMemberInstance(memberSources, receiver, declaring, origin, unit),
    types: run.rules.types, typeWork: run.typeWork, typeExpansion: run.rules.typeExpansion,
    limits: run.limits, graph: run.graph };
}
