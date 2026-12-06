import type { Diagnostic, Result } from "../diag/contract.js";
import { hostDiagnosticCode, orderDiagnostics, resourceLimitDiagnostic, throwInvariant } from "../diag/index.js";
import type { BodyId, DefId, GroupId, ItemNodeRef, ModuleId, NodeRef, SourceNodeRef } from "../ids/contract.js";
import { decodeBodyId } from "../ids/index.js";
import type { DataflowAccount, DataflowResult, DataflowStop } from "../dataflow/contract.js";
import { chargeResultEntries, chargeWork } from "../dataflow/index.js";
import type { CheckedLayoutAlias, CheckedPhase, CheckedTypingCut, Declaration, HirBody, HirNode, SourceFile } from "../ir-hir/contract.js";
import { checkedClassFieldPlacementOf, checkedClassMemberTemplateOf, checkedClosedClosureTemplateOf, checkedImmutableInitializerOf, resolveCheckedLayoutAlias } from "../ir-hir/index.js";
import type { BoundEmbedding, EmbedInput, InferenceDeclaration, InferenceGroup, InferSite, PlacedSignature } from "../ir-infer/contract.js";
import { inferenceBindingSites, inferredPartKey } from "../ir-infer/index.js";
import type { BindingScope, BodyInstance, Signature, SignatureRequest } from "../ir-types/contract.js";
import { instanceKey, internType, readSignature, readType, signatureRequestKey, typePublicationRefusalOf, verifyBindings, viewTypes } from "../ir-types/index.js";
import type { ProgramEvidenceInput, ProgramMemberEvidence, ProgramStaticStorageEvidence, ProgramVerificationWork, TirSpecializationMembers, TirSpecializationPlacement } from "../ir-program/contract.js";
import { createProgramVerificationWork, specializeTir, tirReadyReadAdmission } from "../ir-program/index.js";
import type { ForwardedOverloadResult, StaticStorageOf, TirBindingOwnerVisit, TirBody, TirInitializerSource, TirInitializerSourceOf, TirMemberOccurrence, TirModule,
  TirPrivateExecution, TirPrivateVerifierInput, TirSemanticVerifierInput, TirVerifierInput } from "../ir-tir/contract.js";
import { forwardedOverloadOf, layoutBindingOf, verifyTir, verifyTirModule } from "../ir-tir/index.js";
import type { HostAnalysisInputs } from "./contract.js";
import type { ScopedInferencePublication, SourceSemanticInputs, SourceSemanticWitness } from "./semantic-queries.js";
import type { Database, Query } from "../query/contract.js";
import type { DeclaredSignatureErrorData } from "../decls/contract.js";
import type { ClassSelectionSolveAnswer, ClassSelectionSolveRequest } from "../infer/contract.js";
import type { ElaborateDeps, ElaborateInput, ElaborationCause, ElaborationChild, ElaborationNoResult, ElaborationResult, ElaborationResultDemand } from "../elaborate/contract.js";
import type { QueryRefusal, RunResult } from "../query/contract.js";
import type { DispatchQueries } from "./receiver-dispatch.js";
import type { FormDiagnosticSite } from "../validate/contract.js";
import type { SourceBarrier, SourceModule } from "./source-barrier.js";
import { checkedSourceViews } from "./checked-inputs.js";
import { inferDepsOf } from "./infer-deps-step.js";
import { candidateReplayOf } from "./inference-step.js";
import { completedFormCut, formDiagnosticsQuery } from "./semantic-queries.js";
import { createSourceSemanticDatabase } from "./semantic-queries.js";
import { pipelineWiring } from "./wiring.js";
import { analysisStop } from "./analysis-stop.js";
import { selectExternalEntries, type ExternalEntrySelection } from "./external-entries.js";
import { prepareRequiredExecutions, type RequiredBody, type RequiredExecutions } from "./required-executions.js";
import { planModuleInitialization } from "./module-initialization.js";

function fail(message: string): never {
  return throwInvariant({ owner: "pipeline", query: null, origin: null, message });
}

function isDeclaration(node: HirNode): node is Declaration<CheckedPhase> {
  switch (node.kind) {
    case "VariableDeclaration": case "Parameter": case "BindingElement": case "MissingDeclaration":
    case "FunctionDeclaration": case "ClassDeclaration": case "ClassExpression": case "InterfaceDeclaration":
    case "TypeAliasDeclaration": case "EnumMember": case "EnumDeclaration": case "ImportDeclaration":
    case "NamespaceImport": case "ExportAssignment": case "NamespaceExportDeclaration": case "NamespaceExport":
    case "ExportSpecifier": case "CallSignature": case "ConstructSignature": case "Constructor":
    case "GetAccessor": case "SetAccessor": case "IndexSignature": case "MethodSignature": case "MethodDeclaration":
    case "PropertySignature": case "PropertyDeclaration": case "SemicolonClassElement": case "ClassStaticBlockDeclaration":
    case "NoSubstitutionTemplateLiteral": case "BinaryExpression": case "ArrowFunction": case "FunctionExpression":
    case "CallExpression": case "ObjectLiteralExpression": case "SpreadAssignment": case "PropertyAssignment":
    case "ShorthandPropertyAssignment": case "MappedType": case "TypeLiteral": case "NamedTupleMember":
    case "FunctionType": case "ConstructorType": case "JsxAttributes": case "JsxAttribute": case "JSDocSignature":
    case "SourceFile": case "ModuleDeclaration": case "ImportEqualsDeclaration": case "ExportDeclaration":
    case "ImportClause": case "ImportSpecifier": case "TypeParameter": case "JSDocTypeLiteral": return true;
    default: return false;
  }
}

export interface ReadyTypedSource {
  readonly source: SourceBarrier;
  readonly required: RequiredExecutions;
  readonly bodies: {
    readonly get: (key: string) => TirBody | undefined;
    readonly values: () => IterableIterator<TirBody>;
  };
  readonly placedSignatureOf: (instance: BodyInstance) => PlacedSignature | null;
  readonly constantEntriesOf: (body: TirBody) => readonly number[] | null;
  readonly layoutOnly: (body: TirBody) => boolean;
  readonly signatureIdOf: (request: SignatureRequest) => PlacedSignature["signature"]["id"] | null;
  readonly modules: ReadonlyMap<ModuleId, TirModule>;
  readonly verifierOf: (module: ModuleId) => TirVerifierInput | null;
  readonly sourceNodeOf: (node: SourceNodeRef) => HirNode | null;
  readonly declarationOf: (definition: DefId) => InferenceDeclaration | null;
  readonly staticStorageOf: StaticStorageOf;
  readonly namedInitializerOf: (instance: BodyInstance) => Result<NamedInitializerDemand>;
  readonly database: Database<SourceSemanticInputs, SourceSemanticWitness, DeclaredSignatureErrorData>;
}

export interface TypedSourceBarrier extends ReadyTypedSource {
  readonly initializationRoots: readonly SourceFile<CheckedPhase>[];
  readonly exposure: ExternalEntrySelection;
  readonly programEvidence: (account: DataflowAccount) => DataflowResult<ProgramEvidenceInput>;
}

export interface DiagnosedTypedSource extends ReadyTypedSource {
  readonly refusal: QueryRefusal;
}

export interface NamedInitializerDemand {
  readonly group: GroupId;
  readonly root: HirBody["root"];
  readonly solution: Query<SourceSemanticInputs, GroupId, ScopedInferencePublication, SourceSemanticWitness, DeclaredSignatureErrorData>;
  readonly prepare: (publication: ScopedInferencePublication) => Result<TirBody>;
}

export function typeSourceBarrier(inputs: HostAnalysisInputs, source: SourceBarrier, account: DataflowAccount):
  Result<TypedSourceBarrier> | { readonly kind: "diagnosed"; readonly diagnostics: readonly Diagnostic[]; readonly value: DiagnosedTypedSource } {
  const roots = source.modules;
  const unit = { query: "AnalyzeHostProgram", key: inputs.snapshot.source.input.packages.fingerprint };
  const project = new Set(inputs.snapshot.source.input.packages.modules.filter(module => module.package === inputs.snapshot.source.input.packages.rootPackage)
    .map(module => module.id));
  const scopeOf = (definition: DefId): BindingScope => source.descriptions.get(definition)?.generics
    ?? fail("A binding environment needs its actual checked declaration scope.");
  const base: SourceSemanticInputs = { declarations: { modules: source.modules, types: source.types, typeWork: source.typeWork, bindingScopeOf: scopeOf,
    typeExpansion: inputs.limits.instantiation.typeExpansion, interfaceDescriptionOf: source.interfaceDescriptionOf, classDescriptionOf: source.classDescriptionOf,
    checkedArrayMemberOf: source.checkedArrayMemberOf, checkedArrayIteratorOf: source.checkedArrayIteratorOf },
    instantiation: inputs.limits.instantiation };
  const { database, bind } = createSourceSemanticDatabase(base, inputs.limits.query);
  const checkedModules = new Map<ModuleId, SourceModule>();
  for (const module of roots) checkedModules.set(module.module.module, module);
  const sitesByModule = new Map<ModuleId, readonly FormDiagnosticSite[]>();
  const sites = new Map<ModuleId, Map<number, FormDiagnosticSite>>();
  const sitesByBody = new Map<BodyId, FormDiagnosticSite[]>();
  for (const entry of roots) {
    const indexed = pipelineWiring.validate.indexFormDiagnostics({ role: entry.role, scopeOf: source.checked.formScopeOf }, entry.module);
    sitesByModule.set(entry.module.module, indexed);
    if (indexed.length === 0) continue;
    const qualified = new Map<number, FormDiagnosticSite>();
    const moduleBody = entry.module.bodies.find(body => body.root === entry.module.tree);
    for (const site of indexed) {
      if (site.module !== entry.module.module || entry.nodes[site.report.id] !== site.report || entry.nodes[site.cut.id] !== site.cut
        || qualified.has(site.report.id)) return fail("A Forms index requires its actual unique qualified detector and cut root.");
      qualified.set(site.report.id, site);
      const owner = site.scope.kind === "execution" ? site.scope.body : site.scope.kind === "module-header" ? moduleBody?.body : undefined;
      if (owner !== undefined) {
        const existing = sitesByBody.get(owner);
        if (existing === undefined) sitesByBody.set(owner, [site]);
        else existing.push(site);
      }
    }
    sites.set(entry.module.module, qualified);
  }
  const sources = checkedSourceViews(source.modules, undefined, sitesByModule);
  const forms = formDiagnosticsQuery(base, site => sites.get(site.module)?.get(site.report.id) === site);
  const reports = new Map<FormDiagnosticSite, CheckedTypingCut>();
  const elaborationDiagnostics: Diagnostic[] = [];
  const refusal = (...retained: readonly QueryRefusal[]): QueryRefusal => {
    const [first, ...rest] = orderDiagnostics([...new Set([...database.diagnostics(), ...elaborationDiagnostics,
      ...retained.flatMap(stop => stop.diagnostics)])]);
    if (first === undefined) return fail("A typing refusal must retain its actual diagnostic.");
    return { kind: "refused", diagnostics: [first, ...rest] };
  };
  const typesRefusal = (): QueryRefusal | null => {
    const stopped = typePublicationRefusalOf(source.typeWork);
    if (stopped?.kind === "resource-limit") return fail("A synchronous Types publication stop must retain its actual owning refusal.");
    return stopped;
  };
  const settleReport = (site: FormDiagnosticSite): CheckedTypingCut | QueryRefusal => {
    const result = database.run(forms, site);
    const shared = typesRefusal();
    if (result.kind === "refused" && database.isRecordLimitRefusal(result)) return shared === null ? refusal(result) : refusal(result, shared);
    if (shared !== null) return refusal(shared);
    if (result.kind === "refused") return refusal(result);
    return completedFormCut(site, result.value, database.errorOf);
  };
  for (const module of roots) {
    if (!project.has(module.module.module)) continue;
    for (const site of sitesByModule.get(module.module.module) ?? []) {
      const result = settleReport(site);
      if ("kind" in result) return result;
      reports.set(site, result);
    }
  }
  const cuts = sources.bindForms(site => reports.get(site));
  const items = new Map<DefId, Declaration<CheckedPhase>>();
  let classStaticFields: Set<DefId> | null = null;
  for (const module of source.modules) {
    items.set(module.module.tree.tsonic.definition, module.module.tree);
    for (const item of module.module.items) {
      const node = module.nodes[item.node];
      if (node === undefined || !isDeclaration(node)) return fail("A checked declaration has no actual canonical declaration source node.");
      items.set(item.definition, node);
      if (node.kind === "PropertyDeclaration") {
        let stopped: DataflowStop | null = null;
        const placement = checkedClassFieldPlacementOf(node, () => (stopped = chargeWork(account, 1)) === null);
        if (stopped !== null) return analysisStop(stopped, unit);
        if (placement === "static") {
          const retain = chargeResultEntries(account, classStaticFields === null ? 2 : 1);
          if (retain !== null) return analysisStop(retain, unit);
          (classStaticFields ??= new Set()).add(item.definition);
        }
      }
    }
  }
  const itemOf = (definition: DefId): Declaration<CheckedPhase> => items.get(definition)
    ?? fail("An actual checked declaration is absent from its complete F1 inventory.");
  const bodyOf = (body: BodyId): HirBody => sources.bodies.get(body)
    ?? fail("A requested body is absent from the actual checked source inventory.");
  const checkerDiagnosticsOf = (module: ModuleId) => checkedModules.get(module)?.module.checkerDiagnostics
    ?? fail("A semantic fact needs its actual checked module's diagnostic inventory.");
  const declarationOf = (definition: DefId): InferenceDeclaration | null => {
    const item = items.get(definition);
    if (item === undefined) return null;
    return { scope: scopeOf(definition), parameterCount: "parameters" in item && item.parameters !== null
      && "nodes" in item.parameters ? item.parameters.nodes.length : null,
      endpoints: item.tsonic !== null && "signatures" in item.tsonic ? item.tsonic.signatures : [], family: source.callableFamilyOf(definition) };
  };
  const inference = inferDepsOf({ rules: { libraries: source.libraries, types: source.types, selectedNativeFacts: inputs.snapshot.nativeFacts,
    typeExpansion: inputs.limits.instantiation.typeExpansion }, hirBody: bodyOf, itemOf, bindingScopeOf: scopeOf,
    checkerDiagnosticsOf, checkedNodeOf: sources.nodeOf, callableFamilyOf: source.callableFamilyOf, typeWork: source.typeWork,
    bindings: source.modules.map(module => module.module.bindings), bindingOf: source.bindingOf, limits: inputs.limits.inference,
    graph: inputs.limits.dataflow, structuralCuts: sources.structuralCuts, cuts });
  const grouped = pipelineWiring.infer.groupsOf(inference, [...sources.bodies.keys()].filter(body => !sources.structuralCuts.body(body)));
  if (grouped.kind === "refused") return refusal(grouped);
  type Detected = Extract<ElaborationCause, { readonly kind: "inference" }>;
  const groupOf = new Map<BodyId, { readonly group: InferenceGroup; result?: ScopedInferencePublication | QueryRefusal;
    detectors?: ReadonlyMap<BodyId, Detected> }>();
  for (const group of grouped.value) {
    const root = { group };
    for (const body of group.bodies) groupOf.set(body, root);
  }
  const { queries, productionRefusalOf } = bind({ inference, groups: grouped.value, sources: { ...sources, cuts }, forms, projectForms: reports,
    groupForms: function* (group) {
      for (const body of group.bodies) for (const site of sitesByBody.get(body) ?? [])
        yield { kind: "forms-prerequisite", site, source: { kind: "body", value: { body, node: bodyOf(body).root.id } } };
    }, bindingScopeOf: scopeOf,
  verification: (_group, constraints, result) => {
    const owners = new Map<number, BodyId>();
    for (const system of constraints.constraints) for (const variable of system.variables) owners.set(variable.id, system.body);
    const ownerAt = (site: InferSite): DefId => {
      if (site.kind === "body") return bodyOf(site.body).owner;
      if (site.kind === "constraint" || site.kind === "proof") return bodyOf(site.constraint.body).owner;
      if (site.kind === "variable") {
        const body = owners.get(site.variable);
        if (body !== undefined) return bodyOf(body).owner;
      }
      return fail("A binding occurrence requires its actual qualified inference producer owner.");
    };
    return { types: viewTypes(source.types), selectedNativeFacts: inputs.snapshot.nativeFacts, declarationOf, nominalOf: source.nominalOf,
      nodeExists: reference => sources.nodeOf(reference) !== null, localExists: sources.localExists,
      bindingScopes: inferenceBindingSites({ group: _group, constraints: constraints.constraints, solution: result.solution })
        .map(binding => scopeOf(binding.definition ?? ownerAt(binding.site))) };
  } });
  const solve = (body: BodyId): QueryRefusal | null => {
    const root = groupOf.get(body);
    if (root === undefined) return fail("Every project body requires its actual canonical inference group.");
    if (root.result !== undefined) return null;
    const completed = database.run(queries.solutionOf, root.group.id);
    const typeStopped = typesRefusal();
    const productionStopped = productionRefusalOf();
    const shared = [typeStopped, productionStopped].filter(stop => stop !== null);
    if (completed.kind === "refused" && database.isRecordLimitRefusal(completed)) return refusal(completed, ...shared);
    if (shared.length !== 0) return refusal(...shared);
    let detectors: Map<BodyId, Detected> | undefined;
    if (completed.kind === "completed") for (const emission of completed.value.emissions) {
      const read = chargeWork(account, 1);
      if (read !== null) return refusal(analysisStop(read, unit));
      const { identity } = emission;
      if (identity.kind !== "host" || identity.unit.position.kind !== "source-node" || identity.unit.position.node.kind !== "body")
        return fail("A detected inference error must retain its actual qualified body position.");
      const owner = identity.unit.position.node.value.body;
      if (groupOf.get(owner) !== root) return fail("A detected inference error must belong to its completed group.");
      if (detectors?.has(owner) === true) continue;
      const room = chargeWork(account, 1) ?? chargeResultEntries(account, detectors === undefined ? 3 : 2);
      if (room !== null) return refusal(analysisStop(room, unit));
      const detector = database.errorOf(identity.unit);
      if (detector.kind !== "completed" || detector.error === null)
        return fail("A detected inference error requires its original completed detector.");
      (detectors ??= new Map()).set(owner, { kind: "inference", unit: identity.unit, error: detector.error });
    }
    if (detectors !== undefined) root.detectors = detectors;
    root.result = completed.kind === "refused" ? completed : completed.value;
    return null;
  };
  for (const entry of roots) if (project.has(entry.module.module)) for (const body of entry.module.bodies) {
    if (sources.structuralCuts.body(body.body)) continue;
    const stop = solve(body.body);
    if (stop !== null) return stop;
  }
  type CompletedBody = { readonly body: TirBody; readonly placed: PlacedSignature; readonly members: TirSpecializationMembers | null;
    scopes: readonly BindingScope[] | null };
  const bodies = new Map<string, CompletedBody>();
  let privateGeometry: Map<TirBody, CompletedBody & TirPrivateExecution> | null = null;
  const preparedGeometry = (): ReadonlyMap<TirBody, CompletedBody & TirPrivateExecution> | null => privateGeometry;
  const retainSelected = (key: string, instance: BodyInstance, checked: HirBody, body: TirBody,
    placed: PlacedSignature, members: TirSpecializationMembers | null): QueryRefusal | null => {
    if (source.layoutOperands?.has(checked.body) !== true) {
      bodies.set(key, { body, placed, members, scopes: null });
      return null;
    }
    if (placed.request !== null) return fail("A geometry operand needs its actual execution-only placement.");
    const room = chargeWork(account, 1) ?? chargeResultEntries(account, privateGeometry === null ? 2 : 1);
    if (room !== null) return analysisStop(room, unit);
    const execution = { body, instance, checked, placed, members, scopes: null };
    (privateGeometry ??= new Map()).set(body, execution);
    bodies.set(key, execution);
    return null;
  };
  const refusedInstances = new Map<string, ElaborationNoResult>();
  const instanceResult = (key: string, missing: string): TirBody | ElaborationNoResult => {
    const ready = bodies.get(key)?.body;
    return ready ?? refusedInstances.get(key) ?? fail(missing);
  };
  const blocked = (instance: BodyInstance, refusal: QueryRefusal): ElaborationNoResult =>
    ({ kind: "no-result", instance, causes: [{ kind: "producer", refusal }], diagnostics: [] });
  const staticStorageOf: StaticStorageOf = declaration => {
    const checked = sources.nodeOf({ kind: "item", value: declaration });
    if (checked?.kind !== "VariableDeclaration" && !(checked?.kind === "PropertyDeclaration" && classStaticFields?.has(declaration.owner) === true)
      || !("declaration" in checked.tsonic) || checked.tsonic.declaration.kind !== "definition"
      || checked.tsonic.declaration.definition !== declaration.owner || checked.tsonic.declaredType.kind !== "available") return null;
    if (checked.tsonic.declaredType.value !== null) return checked.tsonic.declaredType.value;
    const initializer = checked.tsonic.initializer;
    if (initializer === null) return null;
    const publication = groupOf.get(initializer)?.result;
    if (publication === undefined || "kind" in publication) return null;
    const part = inferredPartKey({ definition: declaration.owner,
      part: checked.kind === "PropertyDeclaration" ? { kind: "field" } : { kind: "variable" } });
    const variable = publication.signatureVariables.get(part);
    if (variable?.occurrence.body !== initializer) return null;
    const finalized = publication.solution.variables[variable.id];
    return finalized?.variable === variable.id && finalized.error === null ? finalized.value.type : null;
  };
  const enumValueTypeOf: ElaborateDeps<never>["enumValueTypeOf"] = member => {
    const initializer = member.tsonic.valueSource;
    if (initializer === null) return internType(source.types, { kind: "primitive", primitive: "int64" });
    const owner = sources.bodies.get(initializer.body);
    if (owner === undefined || owner.owner !== initializer.definition) return null;
    const publication = groupOf.get(initializer.body)?.result;
    if (publication === undefined || "kind" in publication) return null;
    const placed = publication.placed.get(initializer.body);
    const origin = placed?.signature.owner;
    if (placed === undefined || placed.request !== null || origin?.kind !== "body"
      || origin.value.body !== owner.body || origin.value.node !== owner.root.id) return null;
    return readType(source.types, placed.signature.result).kind !== "error" ? placed.signature.result : null;
  };
  const elaboration = { cuts, types: source.types, typeWork: source.typeWork, rules: inference.rules, nodeOf: sources.nodeOf,
    bodyOf: (body: BodyId) => sources.bodies.get(body) ?? null, itemOf,
    memberSelectionOf: ({ body, node }: NodeRef) => {
      const ready = groupOf.get(body)?.result;
      return ready === undefined || "kind" in ready ? null : ready.memberInventories.get(body)?.get(node) ?? null;
    },
    bindingOf: source.bindingOf, nominalOf: source.nominalOf, bindingScopeOf: scopeOf, staticStorageOf, enumValueTypeOf,
    typeOf: (type: Parameters<typeof readType>[1]) => readType(source.types, type),
    signatureOf: (signature: Parameters<typeof readSignature>[1]) => readSignature(source.types, signature),
    checkerDiagnosticsOf };
  const pay = (work: number, records: number): DataflowStop | null =>
    chargeWork(account, work) ?? (records === 0 ? null : chargeResultEntries(account, records));
  const constantAdmission = (work: number, records: number): QueryRefusal | null => {
    const stop = pay(work, records);
    return stop === null ? null : analysisStop(stop, unit);
  };
  const checkedInitializerOf = <Stop extends object>(item: ItemNodeRef, admit: (work: number, records: number) => Stop | null) =>
    checkedImmutableInitializerOf<Stop>({ admit, nodeOf: sources.nodeOf, parentOf: sources.parentOf,
      bodyOf: body => sources.bodies.get(body) ?? null }, item);
  const immutableInitializerOf: TirInitializerSourceOf = (item, admit) => {
    const proof = checkedInitializerOf(item, admit);
    if (proof.kind === "resource-stop") return proof;
    if (proof.value === null) return { kind: "complete", value: null };
    const keep = admit(3, 1);
    return keep === null ? { kind: "complete", value: { module: proof.value.declaration.origin.module,
      declaration: proof.value.declaration, node: item.node, body: proof.value.body.body, root: proof.value.body.root } }
      : { kind: "resource-stop", stop: keep };
  };
  let geometryInitializers: Map<DefId, TirInitializerSource> | null = null;
  const readyGeometryInitializer: TirInitializerSourceOf = (item, admit) => {
    const start = admit(1, 0);
    if (start !== null) return { kind: "resource-stop", stop: start };
    const owner = item.owner;
    const read = admit(1 + owner.length, 0);
    if (read !== null) return { kind: "resource-stop", stop: read };
    const row = geometryInitializers?.get(owner);
    return { kind: "complete", value: row?.node === item.node ? row : null };
  };
  const retainGeometryInitializer: TirInitializerSourceOf = (item, admit) => {
    const ready = readyGeometryInitializer(item, admit);
    if (ready.kind === "resource-stop" || ready.value !== null) return ready;
    const proof = immutableInitializerOf(item, admit);
    if (proof.kind === "resource-stop" || proof.value === null) return proof;
    const keep = admit(1 + item.owner.length, geometryInitializers === null ? 2 : 1);
    if (keep !== null) return { kind: "resource-stop", stop: keep };
    (geometryInitializers ??= new Map()).set(item.owner, proof.value);
    return proof;
  };
  const emptyScope = (scope: BindingScope): boolean => scope.classParameters.length === 0 && scope.methodParameters.length === 0
    && scope.capturedParameters.length === 0 && scope.selfOwners.length === 0;
  const initializerOf = (item: ItemNodeRef): Result<BodyInstance | null> => {
    const checked = checkedInitializerOf(item, pay);
    if (checked.kind === "resource-stop") return analysisStop(checked.stop, unit);
    if (checked.value === null) return { kind: "ok", value: null, diagnostics: [] };
    const stop = pay(1, 7);
    if (stop !== null) return analysisStop(stop, unit);
    const body = checked.value.body;
    if (!emptyScope(scopeOf(body.owner))) return fail("A module initializer constant requires its complete closed declaration scope.");
    return { kind: "ok", diagnostics: [], value: { body: body.body,
      bindings: { kind: "instantiated", bindings: { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] } } } };
  };
  type ElaborationPlan = { readonly kind: "elaborate"; readonly body: HirBody; readonly instance: BodyInstance; readonly key: string;
    readonly scope: BindingScope; readonly publication: ScopedInferencePublication | QueryRefusal; readonly template: TirBody | null;
    readonly failure: ElaborationNoResult | null; readonly initializers: readonly BodyId[]; retainedTemplates: Set<BodyId> | null };
  type Work = ElaborationPlan
    | { readonly kind: "visit"; readonly body: BodyId; readonly bindings: BodyInstance["bindings"] }
    | { readonly kind: "settle-result"; readonly plan: ElaborationPlan; readonly demand: ElaborationResultDemand;
        readonly target: BodyInstance; readonly key: string; readonly provided: number };
  let layoutAliases: Map<BodyId, CheckedLayoutAlias> | null = null;
  const layoutsAvailable = source.layoutOperands !== null || inputs.snapshot.nativeFacts.geometry.layouts.length !== 0;
  const aliasOf = (body: BodyId): CheckedLayoutAlias | null => layoutAliases?.get(body) ?? null;
  const exposure = selectExternalEntries(source, sources, inputs.snapshot.contributions.externalEntries, account);
  if (exposure.kind !== "complete") return analysisStop(exposure, unit);
  const initialization = planModuleInitialization(inputs.snapshot.entryPoint, source, exposure.value.selections, account);
  if (initialization.kind !== "complete") return analysisStop(initialization, unit);
  const attachments: { readonly key: string; readonly complete: (ready: TirBody) => Result<void> }[] = [];
  const scoped = (scope: BindingScope): boolean => scope.classParameters.length !== 0 || scope.methodParameters.length !== 0
    || scope.capturedParameters.length !== 0 || scope.selfOwners.length !== 0;
  const unopenedChild = (parent: HirBody, child: BodyId, bindings: BodyInstance["bindings"]): HirBody | null => {
    const inProject = project.has(parent.root.origin.module);
    if (inProject && bindings.kind === "parametric") return null;
    const checked = bodyOf(child);
    const item = items.get(checked.owner);
    if (item?.kind === "Parameter" && item.initializer === checked.root && item.tsonic.initializer === child
      || item?.kind === "BindingElement" && item.initializer === checked.root) return checked;
    return parent.root.kind === "SourceFile" && item?.kind === "FunctionDeclaration"
      && item.body === checked.root && item.tsonic.body === child ? checked : null;
  };
  const checkedChildOf = (child: HirBody, instance: BodyInstance, key: string): Extract<ElaborationChild, { kind: "checked" }> =>
    ({ kind: "checked", body: child, instance, onRequired: complete => {
      const stop = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
      if (stop !== null) return analysisStop(stop, unit);
      attachments.push({ key, complete });
      return { kind: "ok", diagnostics: [], value: undefined };
    } });
  const admit = tirReadyReadAdmission(account);
  const parametric = { kind: "parametric" } satisfies BodyInstance["bindings"];
  const empty = { kind: "instantiated", bindings: { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] } } satisfies BodyInstance["bindings"];
  const resultRefusal = (demand: ElaborationResultDemand, contrary: HirNode | null): QueryRefusal => {
    const name = hostDiagnosticCode(contrary === null ? "TSONIC_NATIVE_OVERLOAD_RESULT_UNAVAILABLE" : "TSONIC_INCOMPATIBLE_NATIVE_OVERLOAD_RESULT");
    const code = { kind: "host", name, rendered: name } satisfies Diagnostic["code"];
    return { kind: "refused", diagnostics: [{ code, severity: "error",
      site: { kind: "source", origin: demand.request.context.origin }, source: "pipeline", evidence: [],
      message: contrary === null ? "The selected overload has no independently proved native result for this call."
        : "The implementation returns a native value outside the selected overload result.",
      arguments: [], related: contrary === null ? [] : [{ site: { kind: "source", origin: contrary.origin }, code,
        message: "This implementation return selects a different native alternative." }], fix: null }] };
  };
  const settleResult = (work: Extract<Work, { readonly kind: "settle-result" }>): DataflowResult<Result<ForwardedOverloadResult>> => {
    const { demand, target, key } = work;
    const room = pay(2, 0);
    if (room !== null) return room;
    const unavailable = refusedInstances.get(key);
    if (unavailable !== undefined) {
      const original = unavailable.causes[0];
      return { kind: "complete", value: original.kind === "producer" ? original.refusal
        : original.kind === "form" ? { kind: "refused", diagnostics: original.cut.diagnostics } : refusal() };
    }
    const selected = bodies.get(key);
    if (selected === undefined) return { kind: "complete", value: resultRefusal(demand, null) };
    const read = pay(3, 2);
    if (read !== null) return read;
    const { selection } = demand.request;
    const forwarded = forwardedOverloadOf({ selection, advertised: readSignature(source.types, selection.advertised.signature),
      types: viewTypes(source.types), native: inputs.snapshot.nativeFacts,
      implementation: { checked: bodyOf(target.body), selected: selected.body, placement: selected.placed.signature, provided: work.provided } }, admit);
    if (forwarded.kind === "resource-stop") return forwarded.stop;
    if (forwarded.kind === "incompatible") {
      const paid = pay(2 + forwarded.returned.body.length, 4);
      if (paid !== null) return paid;
      const source = sources.nodeOf({ kind: "body", value: forwarded.returned });
      if (source?.kind !== "ReturnStatement") return fail("A conflicting overload result requires its actual checked return.");
      return { kind: "complete", value: resultRefusal(demand, source) };
    }
    return { kind: "complete", value: forwarded.value === null ? resultRefusal(demand, null)
      : { kind: "ok", value: forwarded.value, diagnostics: [] } };
  };
  const produce = (seeds: readonly BodyId[], bindings: BodyInstance["bindings"]): QueryRefusal | null => {
      const pending: Work[] = seeds.map((body): Work => ({ kind: "visit", body, bindings })).reverse();
      let suspended: Set<string> | null = null;
      while (pending.length !== 0) {
        const next = pending.pop();
        if (next === undefined) return fail("The actual typed work vector is dense.");
        if (next.kind === "visit") {
          const { bindings } = next;
          const mode = bindings.kind;
          const checked = bodyOf(next.body);
          const instance: BodyInstance = { body: checked.body, bindings };
          const key = instanceKey(instance);
          if (bodies.has(key) || refusedInstances.has(key)) continue;
          const site = sources.formOfBody(checked.body);
          if (site !== null) {
            const cut = reports.get(site) ?? settleReport(site);
            if ("kind" in cut) return cut;
            refusedInstances.set(key, { kind: "no-result", instance, causes: [{ kind: "form", cut }], diagnostics: [] });
            continue;
          }
          const scope = scopeOf(checked.owner);
          if (mode === "instantiated" && scoped(scope)) continue;
          const stopped = solve(checked.body);
          if (stopped !== null) return stopped;
          const root = groupOf.get(checked.body);
          if (root?.result === undefined) return fail("Elaboration requires the actual completed inference attempt.");
          const publication = root.result;
          let failure: ElaborationNoResult | null = null;
          if ("kind" in publication) failure = blocked(instance, publication);
          else if (root.detectors !== undefined) {
            const read = chargeWork(account, 1);
            if (read !== null) return refusal(analysisStop(read, unit));
            const detector = root.detectors.get(checked.body);
            if (detector !== undefined) {
              const room = chargeResultEntries(account, 2);
              if (room !== null) return refusal(analysisStop(room, unit));
              failure = { kind: "no-result", instance, causes: [detector], diagnostics: [] };
            }
          }
          if (failure !== null && checked.root.kind !== "SourceFile") {
            refusedInstances.set(key, failure);
            continue;
          }
          const prior = mode === "parametric" ? null : instanceResult(
            instanceKey({ body: checked.body, bindings: { kind: "parametric" } }), "A selected body requires its actual completed template.");
          if (prior !== null && "kind" in prior) { refusedInstances.set(key, { ...prior, instance, diagnostics: [] }); continue; }
          const template = prior;
          const initializers = checked.params.flatMap(parameter => parameter.initializer === null ? [] : [parameter.initializer]);
          const plan: Extract<Work, { kind: "elaborate" }> = { kind: "elaborate", body: checked, instance, key, scope, publication,
            template, failure, initializers, retainedTemplates: null };
          pending.push(plan);
          const eagerDefaults = mode === "parametric" && project.has(checked.root.origin.module) ? initializers : [];
          for (const children of [eagerDefaults, checked.nestedBodies]) {
            for (let index = children.length - 1; index >= 0; index -= 1) {
              const child = children[index];
              if (child === undefined) return fail("The checked nested body inventory is dense.");
              if (unopenedChild(checked, child, bindings) !== null) continue;
              if (mode === "instantiated" && (checked.root.kind === "SourceFile" || inputs.snapshot.nativeFacts.captureFreeCallableCreation === "native-value")) {
                const before = checked.root.kind === "SourceFile" ? null : chargeWork(account, 1 + child.length);
                if (before !== null) return refusal(analysisStop(before, unit));
                const nested = bodyOf(child);
                let stopped: DataflowStop | null = null;
                let retained = false;
                if (checked.root.kind === "SourceFile") {
                  retained = checkedClassMemberTemplateOf(checked.root, itemOf(nested.owner), nested, itemOf,
                    work => (stopped = chargeWork(account, work)) === null) === true;
                } else {
                  stopped = chargeWork(account, 1 + nested.owner.length);
                  if (stopped === null) retained = checkedClosedClosureTemplateOf(itemOf(nested.owner), nested, scopeOf(nested.owner));
                }
                if (stopped !== null) return refusal(analysisStop(stopped, unit));
                if (retained) {
                  const room = chargeResultEntries(account, plan.retainedTemplates === null ? 2 : 1);
                  if (room !== null) return refusal(analysisStop(room, unit));
                  (plan.retainedTemplates ??= new Set()).add(child);
                  continue;
                }
              }
              pending.push({ kind: "visit", body: child, bindings });
            }
          }
          continue;
        }
        const plan = next.kind === "settle-result" ? next.plan : next;
        const { body: checked, instance, key, scope, publication, template } = plan;
        let result: ElaborationResult;
        if (next.kind === "settle-result") {
          const answer = settleResult(next);
          if (answer.kind !== "complete") return refusal(analysisStop(answer, unit));
          result = next.demand.resume(answer.value);
        }
        else {
          const { bindings } = instance;
          const mode = bindings.kind;
          const nestedBodies = checked.nestedBodies.map((body): ElaborationChild => {
            if (next.retainedTemplates?.has(body) === true)
              return instanceResult(instanceKey({ body, bindings: { kind: "parametric" } }),
                "A retained callable template requires its actual independently completed declaration body.");
            const child = { body, bindings };
            const checkedChild = unopenedChild(checked, body, bindings);
            const childKey = instanceKey(child);
            if (checkedChild !== null && (bindings.kind === "instantiated" || !bodies.has(childKey) && !refusedInstances.has(childKey)))
              return checkedChildOf(checkedChild, child, childKey);
            return instanceResult(childKey, "A required nested occurrence needs its actual same-binding body.");
          });
          const initializers = next.initializers.map((body): ElaborationChild => {
            const child = { body, bindings };
            const childKey = instanceKey(child);
            return bindings.kind === "parametric" && (bodies.has(childKey) || refusedInstances.has(childKey))
              ? instanceResult(childKey, "A required default needs its actual same-binding body.")
              : checkedChildOf(bodyOf(body), child, childKey);
          });
          const constraints = "kind" in publication ? undefined : publication.constraints.constraints.find(system => system.body === checked.body);
          if (layoutsAvailable && mode === "parametric" && !("kind" in publication)) {
            const alias = resolveCheckedLayoutAlias({ ...sources, bindingOf: source.bindingOf,
              admit: (work, records) => chargeWork(account, work) ?? (records === 0 ? null : chargeResultEntries(account, records)) }, checked);
            if (alias.kind !== "complete") return analysisStop(alias.stop, unit);
            if (alias.value !== null) {
              const keep = chargeResultEntries(account, layoutAliases === null ? 2 : 1);
              if (keep !== null) return analysisStop(keep, unit);
              (layoutAliases ??= new Map()).set(checked.body, alias.value);
            }
          }
          const geometry: ElaborateInput["constantExecution"] = mode === "instantiated" && source.layoutOperands?.has(checked.body) === true
            ? { kind: "geometry", initializerOf, admit: constantAdmission } : undefined;
          result = pipelineWiring.elaborate.elaborate("kind" in publication ? elaboration : { ...elaboration, cuts: publication.checkedCuts },
            { instance, scope, body: checked, layoutAlias: aliasOf(checked.body),
            ...(geometry === undefined ? {} : { constantExecution: geometry }),
            typing: next.failure ?? ("kind" in publication ? fail("An unavailable group must retain its original cause.") : {
              kind: "ready", constraints: constraints ?? fail("Elaboration requires the actual verified completed group solution."),
              solution: publication.solution, template,
            }), nestedBodies, initializers });
        }
        if (result.kind === "result-demand") {
          const stopped = typesRefusal();
          if (stopped !== null) return refusal(stopped);
          const room = pay(7, 5 + (suspended === null ? 1 : 0));
          if (room !== null) return analysisStop(room, unit);
          const { selection } = result.request;
          const actual = selection.api.body;
          if (result.caller !== instance)
            return fail("An overload result demand must retain its actual selected caller.");
          const [argument] = selection.parameters;
          if (actual !== null && inputs.snapshot.nativeFacts.nonOptionalSumProjection === "known-arm"
            && selection.parameters.length === 1 && argument?.kind === "sum-argument" && argument.parameter === 0 && argument.argument === 0) {
            const target: BodyInstance = { body: actual, bindings: { kind: "instantiated", bindings: selection.implementationBindings } };
            const admitted = admit({ kind: "artifact", instance: target });
            if (admitted !== null) return refusal(analysisStop(admitted, unit));
            const targetKey = instanceKey(target);
            if (targetKey !== key && suspended?.has(targetKey) !== true) {
              const active = suspended ??= new Set();
              active.add(key);
              pending.push({ kind: "settle-result", plan, demand: result, target, key: targetKey, provided: selection.parameters.length });
              if (!bodies.has(targetKey) && !refusedInstances.has(targetKey)) {
                pending.push({ kind: "visit", body: target.body, bindings: target.bindings },
                  { kind: "visit", body: target.body, bindings: parametric });
              }
              continue;
            }
          }
          result = result.resume(resultRefusal(result, null));
          if (result.kind === "result-demand") return fail("A refused result cannot demand more of its own caller.");
        }
        if (next.kind === "settle-result") suspended?.delete(key);
        for (const diagnostic of result.diagnostics) elaborationDiagnostics.push(diagnostic);
        const stopped = typesRefusal();
        if (stopped !== null) return refusal(stopped);
        if (result.kind === "no-result") refusedInstances.set(key, result);
        else {
          if ("kind" in publication) return fail("An incomplete inference attempt cannot publish a Typed body.");
          const placed = publication.placed.get(checked.body);
          const body = result.value;
          if (placed === undefined || body.body !== checked.body || body.owner !== checked.owner
            || body.signature !== placed.signature.id || body.bindings !== instance.bindings)
            return fail("Elaboration must preserve the actual completed body and its placed signature.");
          const members = publication.memberInventories.get(checked.body) ?? null;
          if (body.bindings.kind === "parametric") {
            bodies.set(key, { body, placed, members, scopes: null });
          } else {
            const { classBindings, methodBindings, capturedBindings, selfBindings } = body.bindings.bindings;
            if (template === null || template.body !== body.body || template.owner !== body.owner
              || template.bindings.kind !== "parametric" || template.signature !== placed.signature.id
              || classBindings.length !== 0 || methodBindings.length !== 0 || capturedBindings.length !== 0 || selfBindings.length !== 0
              || scope.classParameters.length !== 0 || scope.methodParameters.length !== 0
              || scope.capturedParameters.length !== 0 || scope.selfOwners.length !== 0)
              return fail("A selected placement must use its verified template and actual complete empty scope.");
            const request = placed.request;
            const stopped = retainSelected(key, instance, checked, body, request === null ? placed : {
              request: { ...request, bindings: body.bindings }, signature: placed.signature,
            }, members);
            if (stopped !== null) return stopped;
          }
        }
      }
      return null;
  };
  for (const module of roots) {
    if (!project.has(module.module.module)) continue;
    const seeds = module.module.bodies.map(body => body.body);
    const stop = produce(seeds, parametric);
    if (stop !== null) return stop;
  }
  const hasTemplateError = refusedInstances.size !== 0
    || database.diagnostics().some(diagnostic => diagnostic.severity === "error")
    || elaborationDiagnostics.some(diagnostic => diagnostic.severity === "error");
  let replayResources: ProgramVerificationWork | null = null;
  const readyReplay = <Value>(selected: RunResult<Value>): Result<Value> => {
    const stopped = typesRefusal();
    if (stopped !== null) return selected.kind === "refused" ? refusal(selected, stopped) : refusal(stopped);
    return selected.kind === "refused" ? selected : { kind: "ok", value: selected.value, diagnostics: [] };
  };
  const declaredSignature = (request: SignatureRequest): Result<Signature> => readyReplay(database.run(queries.declaredSignatureOf, request));
  const selectReplayClass = (request: Exclude<ClassSelectionSolveRequest, { kind: "form-cut" }>): Result<ClassSelectionSolveAnswer> => {
    if (request.kind === "heritageOf") {
      const selected = readyReplay(database.run(queries.heritageOf, request.request));
      return selected.kind === "refused" ? selected : { ...selected, value: { ...request, value: selected.value } };
    }
    if (request.kind === "classInterfaceOf") {
      const selected = readyReplay(database.run(queries.classInterfaceOf, request.request));
      return selected.kind === "refused" ? selected : { ...selected, value: { ...request, value: selected.value } };
    }
    const selected = declaredSignature(request.request);
    return selected.kind === "refused" ? selected : { ...selected, value: { ...request, value: selected.value } };
  };
  const boundEmbedding: Query<SourceSemanticInputs, { readonly instance: string; readonly input: EmbedInput },
    BoundEmbedding, SourceSemanticWitness, DeclaredSignatureErrorData> = {
    name: "boundEmbedding", keyData: ({ instance, input }) =>
      [instance, input.context.occurrence.node, input.role, input.from.type, input.to.type],
    answerPolicy: { kind: "refusal-only" },
    compute: (context, { input }) => {
      if (context.inputs !== base) return fail("A bound embedding needs its actual immutable Query base.");
      return elaboration.rules.embed(input, { typeWork: elaboration.typeWork, unit: { query: context.fact.query, key: context.fact.key } });
    },
  };
  const requireBody = (instance: BodyInstance): RequiredBody => {
    const key = instanceKey(instance);
    const existing = bodies.get(key);
    if (existing !== undefined) return { kind: "ok", diagnostics: [], value: existing.body };
    const failed = refusedInstances.get(key);
    if (failed !== undefined) return failed;
    const stop = produce([instance.body], parametric);
    if (stop !== null) return stop;
    const unavailable = refusedInstances.get(key);
    if (unavailable !== undefined) return unavailable;
    if (instance.bindings.kind === "instantiated") {
      const original = refusedInstances.size === 0 ? undefined
        : refusedInstances.get(instanceKey({ body: instance.body, bindings: parametric }));
      if (original !== undefined) {
        const room = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
        if (room !== null) return analysisStop(room, unit);
        const blocked: ElaborationNoResult = { kind: "no-result", instance, causes: original.causes, diagnostics: [] };
        refusedInstances.set(key, blocked);
        return blocked;
      }
      const checked = bodyOf(instance.body);
      const scope = scopeOf(checked.owner);
      if (scoped(scope)) {
        const template = bodies.get(instanceKey({ body: instance.body, bindings: parametric }));
        if (template === undefined) return refusal();
        const request = template.placed.request;
        const verified = verifyBindings([{ vector: instance.bindings.bindings, scope }], viewTypes(elaboration.types).terms.length,
          (work, scratch) => chargeWork(account, work + scratch));
        if (verified.kind === "resource-stop") return analysisStop(verified.stop, unit);
        if (verified.violations.length !== 0) return fail("A required specialization needs its actual complete checked bindings.");
        let placement: TirSpecializationPlacement;
        if (request === null) placement = { kind: "execution", template: template.placed };
        else {
          const selectedRequest = { ...request, bindings: instance.bindings };
          const selected = declaredSignature(selectedRequest);
          if (selected.kind === "refused") return refusal(selected);
          placement = { kind: "endpoint", template: template.placed, selected: { request: selectedRequest, signature: selected.value } };
        }
        replayResources ??= createProgramVerificationWork(inputs.limits.instantiation, account);
        const specialized = specializeTir(template.body, instance, placement, elaboration.types, replayResources, {
          members: template.members,
          replay: candidateReplayOf(elaboration, account, checked, instance, declaredSignature, unit,
            body => sources.bodies.get(body) ?? null, inference, definition => {
              const site = sources.formOfDeclaration(definition);
              if (site === null) return fail("An ordered replay refusal needs its actual Forms detector.");
              const blocked = reports.get(site) ?? settleReport(site);
              if ("kind" in blocked) return blocked;
              reports.set(site, blocked);
              return { kind: "refused", diagnostics: blocked.diagnostics };
            }, selectReplayClass),
          embedding: (input, result) => {
            const cost = chargeWork(account, 1);
            if (cost !== null) return cost;
            const { occurrence, origin } = input.context;
            const { from, to, role } = input;
            if (occurrence.body !== checked.body || from.component.kind !== "body" || from.component.value.body !== checked.body
              || from.component.value.node !== occurrence.node || to.type !== result)
              return fail("A bound embedding must retain its actual qualified flow endpoints.");
            const authored = sources.nodeOf(from.component);
            if (authored?.origin !== origin || sources.nodeOf(to.component) === null)
              return fail("A bound embedding must retain both actual checked source components.");
            if (role === "return" && placement.kind === "endpoint" && placement.selected.signature.result !== result)
              return fail("A bound return embedding must use its actual selected result.");
            const selected = database.run(boundEmbedding, { instance: key, input });
            const stopped = typesRefusal();
            if (stopped !== null) return selected.kind === "refused" ? refusal(selected, stopped) : refusal(stopped);
            if (selected.kind === "refused") return selected;
            if (selected.value.kind === "error") {
              const room = chargeWork(account, 1) ?? chargeResultEntries(account, 4);
              if (room !== null) return room;
              const { error } = selected.value;
              const [cause] = error.causes;
              const [diagnostic] = selected.diagnostics;
              if (cause?.kind !== "diagnostic" || cause.diagnostic.kind !== "host"
                || diagnostic === undefined || selected.diagnostics.length !== 1)
                return fail("A completed bound error needs its actual detector.");
              const detector = cause.diagnostic.unit;
              const completed = database.errorOf(detector);
              if (completed.kind !== "completed" || completed.error !== error)
                return fail("A bound error must retain its actual completed error position.");
              refusedInstances.set(key, { kind: "no-result", instance,
                causes: [{ kind: "inference", unit: detector, error }], diagnostics: [] });
              return { kind: "refused", diagnostics: [diagnostic] };
            }
            return { kind: "complete", value: pipelineWiring.elaborate.elaborateSelectedConversion(elaboration, selected.value.decision,
              from.type, to.type, role, origin) };
          },
          checkedDefaultOf: owner => {
            const field = chargeWork(account, 1);
            if (field !== null) return field;
            const role = owner.tsonic;
            if (!("initializer" in role) || role.initializer === null)
              return fail("A selected generic default needs its actual placed initializer.");
            const ready = chargeWork(account, 1 + role.initializer.length);
            if (ready !== null) return ready;
            const initializer = bodyOf(role.initializer);
            const itemRead = admit({ kind: "source-declaration", definition: initializer.owner });
            if (itemRead !== null) return itemRead;
            const item = sources.declarationSourceOf(initializer.owner);
            if (item?.kind !== "item" || item.value.owner !== initializer.owner)
              return fail("A selected generic default needs its actual declaration occurrence.");
            const nodeRead = admit({ kind: "static-item", declaration: item.value });
            if (nodeRead !== null) return nodeRead;
            const authored = sources.nodeOf(item);
            const declaration = role.declaration;
            const local = typeof declaration === "string" || declaration.kind !== "local" ? null : declaration.local;
            const localRead = local === null ? null : chargeWork(account, 1);
            if (localRead !== null) return localRead;
            const location = local === null ? null : checked.locals[local.local]?.declaration;
            if ((typeof declaration === "string" ? initializer.owner !== declaration
              : declaration.kind === "definition" ? initializer.owner !== declaration.definition
              : local === null || local.body !== checked.body || location?.kind !== "item"
                || location.value.owner !== initializer.owner || location.value.node !== owner.id)
              || authored?.kind !== owner.kind || authored.id !== owner.id || authored.origin.module !== owner.origin.module
              || authored.initializer === null || authored.initializer !== initializer.root)
              return fail("A selected generic default must retain its actual qualified checked owner and root.");
            return { kind: "complete", value: authored.initializer };
          },
        });
        if (specialized.kind === "refused") return refusedInstances.get(key) ?? refusal(specialized);
        if (specialized.kind === "resource-limit") return refusal({ kind: "refused", diagnostics: [resourceLimitDiagnostic({
          owner: "ir-program", limit: specialized.dimension, maximum: specialized.maximum,
          site: { kind: "source", origin: template.body.root.origin }, unit: { request: unit, position: { kind: "result" } },
        })] });
        const placed = placement.kind === "endpoint" ? placement.selected
          : { request: null, signature: readSignature(elaboration.types, specialized.value.signature) };
        for (let position = 0; position < specialized.defaults.length; position += 1) {
          const step = chargeWork(account, 1);
          if (step !== null) return analysisStop(step, unit);
          const owner = specialized.defaults[position];
          if (owner === undefined) return fail("A selected generic body retains its complete actual default owners.");
          const unopened = owner.initializer;
          if (unopened.kind !== "checked-default") return fail("A selected generic default must be independently authorized before attachment.");
          const role = owner.tsonic;
          if (owner.kind === "BindingElement" && (!("present" in role) || role.present === null)) continue;
          const initializer = "initializer" in role ? role.initializer : null;
          if (initializer === null) return fail("A selected generic default needs its actual initializer body.");
          const requested = { body: initializer, bindings: instance.bindings };
          const reserve = admit({ kind: "artifact", instance: requested }) ?? chargeResultEntries(account, 2);
          if (reserve !== null) return analysisStop(reserve, unit);
          const key = instanceKey(requested);
          attachments.push({ key, complete: ready => pipelineWiring.elaborate.attachDefault(elaboration, owner, unopened, ready) });
        }
        const stopped = retainSelected(key, instance, checked, specialized.value, placed, specialized.members);
        if (stopped !== null) return stopped;
        return { kind: "ok", diagnostics: [], value: specialized.value };
      }
    }
    const selectionStop = produce([instance.body], instance.bindings);
    if (selectionStop !== null) return selectionStop;
    const rejected = refusedInstances.get(key);
    if (rejected !== undefined) return rejected;
    const ready = bodies.get(key);
    if (ready === undefined) return fail("A required execution needs its actual bound local Typed producer.");
    return { kind: "ok", diagnostics: [], value: ready.body };
  };
  const explicit: TirBody[] = [];
  for (const root of initialization.value) {
    const result = requireBody({ body: root.tsonic.body, bindings: empty });
    if (result.kind === "refused") return hasTemplateError ? refusal(result) : result;
    if (result.kind === "ok") explicit.push(result.value);
  }
  for (const [body, mode] of exposure.value.bodies) {
    const result = requireBody({ body, bindings: mode === "parametric" ? parametric : empty });
    if (result.kind === "refused") return hasTemplateError ? refusal(result) : result;
    if (result.kind === "ok" && mode === "instantiated") explicit.push(result.value);
  }
  const readDeclared = (request: SignatureRequest): Signature | null => {
    const answer = database.readCompleted(queries.declaredSignatureOf, request);
    return answer?.kind === "completed" ? answer.value : null;
  };
  const dispatchForm = (definition: DefId): QueryRefusal | null => {
    const site = sources.formOfDeclaration(definition);
    if (site === null) return null;
    const cut = reports.get(site) ?? settleReport(site);
    if ("kind" in cut) return cut;
    reports.set(site, cut);
    return { kind: "refused", diagnostics: cut.diagnostics };
  };
  const settleDispatch = <Value>(answer: RunResult<Value>): DataflowResult<Value> => {
    const shared = [typesRefusal(), productionRefusalOf()].filter(stop => stop !== null);
    if (shared.length !== 0) return answer.kind === "refused" ? refusal(answer, ...shared) : refusal(...shared);
    return answer.kind === "refused" ? answer : { kind: "complete", value: answer.value };
  };
  const dispatchQueries: DispatchQueries = {
    typeExpansion: inputs.limits.instantiation.typeExpansion,
    iteratorCallsOf: at => {
      const completed = groupOf.get(at.body)?.result;
      return completed === undefined || "kind" in completed ? null : completed.iteratorCallsOf(at);
    },
    readyBodyOf: instance => bodies.get(instanceKey(instance))?.body ?? null,
    nativeMethodOf: at => {
      const completed = groupOf.get(at.body)?.result;
      return completed === undefined || "kind" in completed ? null : completed.nativeMethodOf(at);
    },
    membersOf: receiver => {
      const type = readType(source.types, receiver);
      if (type.kind !== "declared" || type.facet !== "instance" || type.extent !== null)
        return fail("A reached dispatch inventory requires its actual instance class.");
      return dispatchForm(type.definition) ?? settleDispatch(database.run(queries.membersOf, receiver));
    },
    heritageOf: request => dispatchForm(request.declaration) ?? settleDispatch(database.run(queries.heritageOf, request)),
    classInterfaceOf: request => dispatchForm(request.declaration) ?? settleDispatch(database.run(queries.classInterfaceOf, request)),
    signatureOf: request => dispatchForm(request.definition) ?? settleDispatch(database.run(queries.declaredSignatureOf, request)),
  };
  if (explicit.length === 0 && (hasTemplateError || refusedInstances.size !== 0)) return refusal();
  const required = prepareRequiredExecutions(source, sources, explicit, requireBody, readDeclared,
    (instance, body, node) => {
      const completed = bodies.get(instanceKey(instance));
      return completed?.body === body ? completed.members?.get(node) ?? null : null;
    },
    elaboration.rules.correspondImplementation, dispatchQueries, account, unit);
  if (required.kind === "refused") return !hasTemplateError && refusedInstances.size === 0 ? required : refusal(required);
  const diagnosed = required.value.unavailable !== null || hasTemplateError || refusedInstances.size !== 0;
  const verificationStop = (stop: DataflowStop): QueryRefusal => {
    const refused = analysisStop(stop, unit);
    return diagnosed ? refusal(refused) : refused;
  };
  if (diagnosed) {
    if (required.value.operations.length === 0) return refusal();
    const candidates = bodies.entries();
    const count = bodies.size;
    for (let position = 0; position < count; position += 1) {
      const paid = chargeWork(account, 1);
      if (paid !== null) return verificationStop(paid);
      const candidate = candidates.next();
      if (candidate.done) return fail("A diagnosed source needs its actual prepared body inventory.");
      const [key, { body }] = candidate.value;
      const retain = body.bindings.kind === "parametric"
        ? body.root.kind !== "SourceFile" || required.value.moduleExecutions.has(body.root.origin.module)
        : required.value.entriesByInstance.has(key);
      if (!retain) bodies.delete(key);
    }
  }
  let constantEntries: Map<TirBody, readonly number[]> | null = null;
  if (source.enumInitializers.size !== 0) for (const body of source.enumInitializers) {
    const admission = chargeWork(account, 1 + body.length);
    if (admission !== null) return verificationStop(admission);
    if (!required.value.moduleExecutions.has(bodyOf(body).root.origin.module)) continue;
    const initializer = { body, bindings: empty };
    const demanded = requireBody(initializer);
    if (demanded.kind === "refused") return diagnosed ? refusal(demanded) : demanded;
    if (demanded.kind === "no-result") return refusal();
    const selected = bodies.get(instanceKey(initializer));
    if (selected === undefined) return fail("A demanded enum constant retains its independently placed initializer.");
    if (selected.placed.request !== null || selected.placed.signature.parameters.length !== 0
      || selected.body.params.length !== 0 || selected.body.captures.length !== 0)
      return fail("An enum constant initializer has its actual argumentless and capture-free execution placement.");
    const growth = chargeResultEntries(account, constantEntries === null ? 3 : 2);
    if (growth !== null) return verificationStop(growth);
    constantEntries ??= new Map();
    constantEntries.set(selected.body, [selected.placed.signature.parameters.length]);
  }
  const constantEntriesOf = (body: TirBody): readonly number[] | null => constantEntries?.get(body) ?? null;
  const layoutOnly = ({ body, root }: TirBody): boolean => source.layoutOperands?.has(body) === true ||
    root.kind !== "SourceFile" && root.kind !== "Block" && layoutBindingOf(root) !== null;
  for (let index = 0; index < attachments.length; index += 1) {
    const stop = chargeWork(account, 1);
    if (stop !== null) return verificationStop(stop);
    const slot = attachments[index];
    if (slot === undefined) return fail("The retained unopened declaration slots must be dense.");
    const ready = bodies.get(slot.key);
    if (ready === undefined) continue;
    const attached = slot.complete(ready.body);
    if (attached.kind === "refused") return refusal(attached);
  }
  const scopesFrom = <Stop extends object>(fallbackOwner: () => DefId, visit: TirBindingOwnerVisit<Stop>): {
    readonly kind: "complete"; readonly scopes: readonly BindingScope[];
  } | { readonly kind: "resource-stop"; readonly stop: Stop } => {
    const scopes: BindingScope[] = [];
    const stop = visit(owner => {
      const actual = owner ?? fallbackOwner();
      scopes.push(scopeOf(actual));
      return null;
    });
    return stop === null ? { kind: "complete", scopes } : { kind: "resource-stop", stop };
  };
  const semantic = (original: SourceModule["module"]): TirSemanticVerifierInput => ({
    types: viewTypes(source.types), selectedNativeFacts: inputs.snapshot.nativeFacts,
    bindingProjection: { interner: source.types, limits: inputs.limits.instantiation.typeExpansion },
    declarationOf, declarationSourceOf: sources.declarationSourceOf, nominalOf: source.nominalOf,
    nodeOf: sources.nodeOf, bindingOf: source.bindingOf, localExists: sources.localExists, staticStorageOf,
    diagnostics: original.checkerDiagnostics, bodyOf: instance => bodies.get(instanceKey(instance))?.body ?? null,
    checkedBodyOf: body => ({ kind: "complete", value: sources.bodies.get(body) ?? null }),
    immutableInitializerOf,
    layoutAliasOf: layoutAliases === null ? null : aliasOf,
    layoutOperandOf: instance => {
      if (source.layoutOperands?.has(instance.body) !== true) return null;
      const root = bodies.get(instanceKey(instance))?.body.root;
      return root === undefined || root.kind === "Block" || root.kind === "SourceFile" ? null : root;
    },
    requiredEntriesOf: instance => {
      const key = instanceKey(instance);
      const runtime = required.value.entriesByInstance.get(key)?.provided;
      if (runtime !== undefined || constantEntries === null) return runtime ?? null;
      const body = bodies.get(key)?.body;
      return body === undefined ? null : constantEntriesOf(body);
    },
    memberTableOf: (instance, occurrence) => occurrence.kind === "selection" && occurrence.ordinal === 0
      ? bodies.get(instanceKey(instance))?.members?.get(occurrence.node)
        ?? fail("A selected member needs its actual ready canonical member inventory.")
      : fail("A constructed member needs its actual ready canonical inventory."),
  });
  const geometry = preparedGeometry();
  if (geometry !== null) {
    const executions = geometry.values();
    for (let position = 0; position < geometry.size; position += 1) {
      const stopped = chargeWork(account, 1);
      if (stopped !== null) return verificationStop(stopped);
      const row = executions.next();
      if (row.done) return fail("Private geometry retains each actual Typed producer row.");
      const execution = row.value;
      const root = execution.checked.root;
      const original = checkedModules.get(root.origin.module);
      if (original === undefined) return fail("A private Typed execution needs its original qualified Checked source.");
      const propertyRead = chargeWork(account, 1);
      if (propertyRead !== null) return verificationStop(propertyRead);
      const property = sources.parentOf(root);
      if (property === null || property.kind !== "PropertyAssignment" && property.kind !== "ShorthandPropertyAssignment")
        return fail("A private geometry operand needs its actual checked property.");
      const descriptorRead = chargeWork(account, 1);
      if (descriptorRead !== null) return verificationStop(descriptorRead);
      const descriptor = sources.parentOf(property);
      const quote = descriptor?.kind === "ObjectLiteralExpression" ? descriptor.tsonic : null;
      if (descriptor === null || quote?.role !== "layout-quote")
        return fail("A private geometry operand needs its actual checked layout quotation.");
      const module = original.module.module;
      let scopes: readonly BindingScope[] | null = null;
      const input: TirPrivateVerifierInput = {
        ...semantic(original.module), execution, immutableInitializerOf: retainGeometryInitializer,
        selection: { kind: "geometry", call: quote.call, property: property.id, descriptor: descriptor.id },
        source: { module, nodeAt: node => original.nodes[node], bodyOf: body => {
          const candidate = sources.bodies.get(body);
          return candidate?.root.origin.module === module ? candidate : undefined;
        } },
        bindingScopesOf: (instance, subject, visit) => {
          if (instance.body !== execution.instance.body || instance.bindings !== execution.instance.bindings || subject !== execution.body)
            return { kind: "complete", scopes: null };
          const result = scopesFrom(() => execution.checked.owner, visit);
          if (result.kind === "complete") scopes = result.scopes;
          return result;
        },
      };
      const verified = verifyTir(input, admit)(execution.body);
      if (verified.kind === "resource-stop") return verificationStop(verified.stop);
      if (verified.violations.length !== 0) return fail(`The actual private geometry body violates ${verified.violations[0]?.rule}.`);
      execution.scopes = scopes ?? fail("A verified private Typed body retains its actual binding scopes.");
    }
  }
  const modules = new Map<ModuleId, TirModule & { readonly bodies: TirBody[] }>();
  for (const module of roots) {
    const own: TirBody[] = [];
    for (const checked of module.module.bodies) {
      const row = bodies.get(instanceKey({ body: checked.body, bindings: parametric }));
      if (row !== undefined) own.push(row.body);
    }
    const root = bodies.get(instanceKey({ body: module.module.tree.tsonic.body, bindings: parametric }))?.body.root;
    if (root !== undefined && root.kind !== "SourceFile") return fail("The module initializer requires its actual SourceFile.");
    modules.set(module.module.module, { module: module.module.module, tree: root === undefined
      ? { kind: "checked-root", root: module.module.tree } : { kind: "ready-root", root }, bodies: own });
  }
  for (const { body } of bodies.values()) {
    if (body.bindings.kind !== "instantiated" || geometry?.has(body) === true) continue;
    const module = modules.get(body.root.origin.module);
    if (module === undefined) return fail("A selected typed body requires its actual checked module.");
    module.bodies.push(body);
  }
  const verifiers = new Map<ModuleId, TirVerifierInput>();
  const prepareVerifier = (module: ModuleId): { readonly input: TirVerifierInput; readonly finish: () => void } | null => {
    const original = checkedModules.get(module)?.module;
    const typed = modules.get(module);
    if (original === undefined || typed === undefined) return null;
    let moduleScopes: readonly BindingScope[] | null = null;
    const scopeRow = (instance: BodyInstance) => {
      const row = bodies.get(instanceKey(instance));
      return row?.body.root.origin.module === module ? row : null;
    };
    let scopeReader: TirVerifierInput["bindingScopesOf"] = (target, subject, visit) => {
      if (target.kind === "module") {
        if (target.module !== module || subject !== typed) return { kind: "complete", scopes: null };
        if (moduleScopes !== null) return { kind: "complete", scopes: moduleScopes };
        if (visit === null) return fail("An initial typed module scope requires its owned binding roles.");
        const result = scopesFrom(() => fail("An unowned module binding needs its actual checked lexical owner."), visit);
        if (result.kind === "complete") moduleScopes = result.scopes;
        return result;
      }
      const row = scopeRow(target.instance);
      if (row === null || row.body !== subject) return { kind: "complete", scopes: null };
      if (row.scopes !== null) return { kind: "complete", scopes: row.scopes };
      if (visit === null) return fail("An initial typed body scope requires its owned binding roles.");
      const result = scopesFrom(() => bodyOf(target.instance.body).owner, visit);
      if (result.kind === "complete") row.scopes = result.scopes;
      return result;
    };
    const input: TirVerifierInput = { ...semantic(original), source: original, module: typed, immutableInitializerOf: readyGeometryInitializer,
      bindingScopesOf: (target, subject, visit) => scopeReader(target, subject, visit) };
    return { input, finish: () => {
      scopeReader = target => ({ kind: "complete", scopes: target.kind === "module" ? target.module === module ? moduleScopes : null
        : scopeRow(target.instance)?.scopes ?? null });
    } };
  };
  for (const module of modules.values()) {
    const prepared = prepareVerifier(module.module);
    if (prepared === null) return fail("A published typed module needs its actual checked source verification input.");
    const { input, finish } = prepared;
    const checkedModule = verifyTirModule(input, module, admit);
    if (checkedModule.kind === "resource-stop") return verificationStop(checkedModule.stop);
    const violations = checkedModule.violations;
    if (violations.length !== 0) return fail(`The actual typed module violates ${violations[0]?.rule}.`);
    const verifyBody = verifyTir(input, admit);
    for (const body of module.bodies) {
      const checkedBody = verifyBody(body);
      if (checkedBody.kind === "resource-stop") return verificationStop(checkedBody.stop);
      const violations = checkedBody.violations;
      if (violations.length !== 0) return fail(`The actual typed body violates ${violations[0]?.rule}.`);
    }
    finish();
    verifiers.set(module.module, input);
  }
  const verifierOf = (module: ModuleId): TirVerifierInput | null => verifiers.get(module) ?? null;
  const namedInitializerOf = (instance: BodyInstance): Result<NamedInitializerDemand> => {
    const identity = admit({ kind: "artifact", instance });
    if (identity !== null) return analysisStop(identity, unit);
    const decoded = decodeBodyId(instance.body);
    if (decoded.kind !== "decoded" || decoded.value.role !== "initializer" || decoded.value.ordinal !== 0
      || instance.bindings.kind !== "instantiated")
      return fail("A named constant request must retain its actual closed initializer role.");
    const sourceRead = admit({ kind: "source-declaration", definition: decoded.value.owner });
    if (sourceRead !== null) return analysisStop(sourceRead, unit);
    const declaration = sources.declarationSourceOf(decoded.value.owner);
    if (declaration?.kind !== "item") return fail("A named constant request must retain its independently checked declaration.");
    const qualified = checkedInitializerOf(declaration.value, pay);
    if (qualified.kind === "resource-stop") return analysisStop(qualified.stop, unit);
    const checked = qualified.value?.body;
    if (checked?.body !== instance.body) return fail("A named constant request must retain its actual immutable initializer.");
    const scopeRead = pay(1, 2);
    if (scopeRead !== null) return analysisStop(scopeRead, unit);
    const scope = scopeOf(checked.owner);
    const verifiedBindings = verifyBindings([{ scope, vector: instance.bindings.bindings }], viewTypes(source.types).terms.length, pay);
    if (verifiedBindings.kind === "resource-stop") return analysisStop(verifiedBindings.stop, unit);
    if (verifiedBindings.violations.length !== 0 || !emptyScope(scope))
      return fail("A named constant request must retain the complete bindings of its actual declaration.");
    const groupRead = pay(1 + checked.body.length, 0);
    if (groupRead !== null) return analysisStop(groupRead, unit);
    const group = groupOf.get(checked.body)?.group.id;
    if (group === undefined) return fail("A named constant request must retain the actual initializer inference group.");
    const retained = pay(1, 2);
    if (retained !== null) return analysisStop(retained, unit);
    return { kind: "ok", diagnostics: [], value: { group, root: checked.root, solution: queries.solutionOf,
      prepare: publication => {
        const sticky = pay(1, 0);
        if (sticky !== null) return analysisStop(sticky, unit);
        const shared = typesRefusal() ?? productionRefusalOf();
        if (shared !== null) return shared;
        if (publication.solution.group !== group) return fail("A named initializer must receive its own completed inference group.");
        const emissions = publication.emissions;
        for (let ordinal = 0; ordinal < emissions.length; ordinal += 1) {
          const read = pay(1, 0);
          if (read !== null) return analysisStop(read, unit);
          const emission = emissions[ordinal];
          if (emission === undefined) return fail("A named initializer requires dense completed inference emissions.");
          const position = emission.identity.kind === "host" ? emission.identity.unit.position : null;
          if (position?.kind === "source-node" && position.node.kind === "body" && position.node.value.body === checked.body)
            return { kind: "refused", diagnostics: [emission.diagnostic] };
        }
        const inputs = pay(3, 0);
        if (inputs !== null) return analysisStop(inputs, unit);
        if (checked.params.length !== 0 || checked.captures.length !== 0 || checked.nestedBodies.length !== 0) {
          const code = hostDiagnosticCode("TSONIC_CONSTANT_EVALUATION_FAILED");
          return { kind: "refused", diagnostics: [{ code: { kind: "host", name: code, rendered: code }, severity: "error",
            site: { kind: "source", origin: checked.root.origin }, source: "pipeline", evidence: [],
            message: "A named layout initializer must be a capture-free constant expression without a nested execution.",
            arguments: [], related: [], fix: null }] };
        }
        const systemsRead = pay(1, 0);
        if (systemsRead !== null) return analysisStop(systemsRead, unit);
        const systems = publication.constraints.constraints;
        let constraints: typeof systems[number] | undefined;
        for (let ordinal = 0; ordinal < systems.length; ordinal += 1) {
          const read = pay(1, 0);
          if (read !== null) return analysisStop(read, unit);
          const system = systems[ordinal];
          if (system === undefined) return fail("A named initializer requires dense completed inference constraints.");
          if (system.body === checked.body) {
            constraints = system;
            break;
          }
        }
        const placementRead = pay(1 + checked.body.length, 0);
        if (placementRead !== null) return analysisStop(placementRead, unit);
        const placed = publication.placed.get(checked.body);
        if (constraints === undefined || placed === undefined || placed.request !== null)
          return fail("A named initializer requires its actual completed execution-only placement.");
        const room = pay(1, 4);
        if (room !== null) return analysisStop(room, unit);
        const result = pipelineWiring.elaborate.elaborate({ ...elaboration, cuts: publication.checkedCuts }, {
          instance, scope, body: checked, layoutAlias: null,
          constantExecution: { kind: "initializer", initializerOf, admit: constantAdmission },
          typing: { kind: "ready", constraints, solution: publication.solution, template: null }, nestedBodies: [], initializers: [],
        });
    if (result.kind === "result-demand") return resultRefusal(result, null);
        if (result.kind !== "ok") {
          const cause = result.causes[0];
          if (cause.kind === "producer") return cause.refusal;
          if (cause.kind === "form") return { kind: "refused", diagnostics: cause.cut.diagnostics };
          return fail("An unavailable initializer needs its actual prior inference detector.");
        }
        const body = result.value;
        const execution = { body, instance, checked, placed };
        const original = checkedModules.get(checked.root.origin.module);
        if (original === undefined) return fail("A named initializer requires its actual enclosing Checked module.");
        const base = semantic(original.module);
        const verifier: TirPrivateVerifierInput = { ...base, execution,
          bodyOf: requested => requested === instance ? body : base.bodyOf(requested),
          selection: { kind: "initializer", declaration: declaration.value },
          source: { module: original.module.module, nodeAt: node => original.nodes[node],
            bodyOf: body => sources.bodies.get(body) },
          bindingScopesOf: (request, subject, visit) => request.body !== instance.body || request.bindings !== instance.bindings || subject !== body
            ? { kind: "complete", scopes: null } : scopesFrom(() => checked.owner, visit),
        };
        const verified = verifyTir(verifier, admit)(body);
        if (verified.kind === "resource-stop") return analysisStop(verified.stop, unit);
        if (verified.violations[0] !== undefined) return fail(`The actual private initializer violates ${verified.violations[0].rule}.`);
        return result;
      } } };
  };
  const placedSignatureOf = (instance: BodyInstance): PlacedSignature | null => bodies.get(instanceKey(instance))?.placed ?? null;
  const signatureIdOf = (request: SignatureRequest): PlacedSignature["signature"]["id"] | null => {
    let ordinal = 0;
    for (const endpoint of declarationOf(request.definition)?.endpoints ?? []) {
      if (endpoint.role !== request.endpoint) continue;
      if (ordinal++ !== request.ordinal) continue;
      if (endpoint.body === null) return required.value.declaredPlacements?.get(signatureRequestKey(request))?.signature.id ?? null;
      const placed = placedSignatureOf({ body: endpoint.body, bindings: request.bindings });
      return placed?.request !== null && placed !== null && signatureRequestKey(placed.request) === signatureRequestKey(request)
        ? placed.signature.id : null;
    }
    return null;
  };
  const programEvidence = (account: DataflowAccount): DataflowResult<ProgramEvidenceInput> => {
    const setup = chargeWork(account, 1) ?? chargeResultEntries(account, 5);
    if (setup !== null) return setup;
    const checked: ProgramEvidenceInput["checked"][number][] = [];
    const members: ProgramMemberEvidence[] = [];
    const signatures: PlacedSignature[] = [];
    const storage: ProgramStaticStorageEvidence[] = [];
    let layoutOperands: NonNullable<ProgramEvidenceInput["layoutOperands"]>[number][] | null = null;
    for (let position = 0; position < source.modules.length; position += 1) {
      const stop = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
      if (stop !== null) return stop;
      const entry = source.modules[position];
      if (entry === undefined) return fail("The actual checked module evidence inventory is dense.");
      checked.push(entry.module);
    }
    const bodyRows = bodies.values();
    for (let position = 0; position < bodies.size; position += 1) {
      const stop = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
      if (stop !== null) return stop;
      const row = bodyRows.next();
      if (row.done) return fail("The completed placed body evidence retains every original row.");
      const { body, placed, members: inventory } = row.value;
      signatures.push(placed);
      if (source.layoutOperands?.has(body.body) === true) {
        const retained = chargeWork(account, 1) ?? chargeResultEntries(account, layoutOperands === null ? 3 : 2);
        if (retained !== null) return retained;
        const view = modules.get(body.root.origin.module);
        if (view === undefined || body.root.kind === "SourceFile" || body.root.kind === "Block")
          return fail("A geometry operand retains its verified expression and actual module.");
        (layoutOperands ??= []).push({ tree: view.tree, instance: { body: body.body, bindings: body.bindings }, root: body.root });
      }
      if (inventory === null) continue;
      const entries = inventory.entries();
      for (let index = 0; index < inventory.size; index += 1) {
        const admission = chargeWork(account, 1) ?? chargeResultEntries(account, 4);
        if (admission !== null) return admission;
        const member = entries.next();
        if (member.done) return fail("The actual member evidence inventory is dense.");
        const [node, selected] = member.value;
        const instance = { body: body.body, bindings: body.bindings };
        const occurrence: TirMemberOccurrence = { kind: "selection", node, ordinal: 0 };
        const { inventory, accessors, inheritedField } = selected;
        if (accessors !== undefined) {
          const retained = chargeWork(account, 1);
          if (retained !== null) return retained;
          members.push({ instance, occurrence, inventory, accessors });
        } else if (inheritedField !== undefined) {
          const retained = chargeWork(account, 1);
          if (retained !== null) return retained;
          members.push({ instance, occurrence, inventory, inheritedField });
        } else members.push({ instance, occurrence, inventory });
      }
    }
    const declared = required.value.declaredPlacements;
    if (declared !== null) {
      const placements = declared.values();
      for (let position = 0; position < declared.size; position += 1) {
        const stop = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
        if (stop !== null) return stop;
        const row = placements.next();
        if (row.done) return fail("The completed selected declaration evidence retains every original row.");
        signatures.push(row.value);
      }
    }
    const itemRows = items.entries();
    for (let position = 0; position < items.size; position += 1) {
      const stop = chargeWork(account, 1);
      if (stop !== null) return stop;
      const row = itemRows.next();
      if (row.done) return fail("The checked static storage candidates are complete.");
      const [owner, node] = row.value;
      if (node.kind !== "VariableDeclaration" && (node.kind !== "PropertyDeclaration" || classStaticFields?.has(owner) !== true)) continue;
      const admission = chargeResultEntries(account, 3);
      if (admission !== null) return admission;
      const declaration = { owner, node: node.id };
      storage.push({ declaration, storage: staticStorageOf(declaration) });
    }
    return { kind: "complete", value: { checked, members, signatures, storage, layoutOperands } };
  };
  const ready: ReadyTypedSource = { source, modules, verifierOf, sourceNodeOf: sources.nodeOf, declarationOf, database, staticStorageOf, constantEntriesOf, layoutOnly, namedInitializerOf,
    bodies: { get: key => bodies.get(key)?.body, *values() { for (const entry of bodies.values()) yield entry.body; } },
    placedSignatureOf, signatureIdOf, required: required.value };
  if (diagnosed) {
    const original = refusal();
    return { kind: "diagnosed", diagnostics: original.diagnostics, value: { ...ready, refusal: original } };
  }
  const diagnostics = [...new Set([...database.diagnostics(), ...elaborationDiagnostics])];
  return { kind: "ok", diagnostics, value: { ...ready, programEvidence, exposure: exposure.value, initializationRoots: initialization.value } };
}
