import type { CallerRefusal, DataflowAccount, DataflowResult, DataflowStop } from "../dataflow/contract.js";
import { chargeResultEntries, chargeWork } from "../dataflow/index.js";
import type { Result } from "../diag/contract.js";
import { orderDiagnostics, resourceLimitDiagnostic, throwInvariant } from "../diag/index.js";
import type { DefId, ItemNodeRef, ModuleId, NodeId, SigId, SourceNodeRef, TyId } from "../ids/contract.js";
import { decodeModuleId, encodeKey } from "../ids/index.js";
import type {
  BodyRecord, HostProgram, ModuleBodies, ProgramEvidence, ProgramIdentityImage, ProgramIndex, ProgramVerificationContext,
  ProgramVerificationWork, SignatureRecord,
} from "../ir-program/contract.js";
import { admitProgramReadyRow, canonicalizeProgram, createProgramVerificationWork, verifyModuleBodies, verifyProgramIndex } from "../ir-program/index.js";
import type { BindingScope, BodyInstance, Execution } from "../ir-types/contract.js";
import { executionKey, exportTypes, instanceKey, nativeFactsKey, signatureRequestKey, viewTypes } from "../ir-types/index.js";
import type { InferenceDeclaration } from "../ir-infer/contract.js";
import type { TirBody, TirMemberEvidence, TirMemberOccurrence, TirVerifierInput } from "../ir-tir/contract.js";
import type { Expression } from "../ir-hir/contract.js";
import type { TypedPhase } from "../ir-tir/contract.js";
import type { MirBody } from "../ir-mir/contract.js";
import type { HostAnalysisInputs } from "./contract.js";
import type { TypedSourceBarrier } from "./typed-barrier.js";
import type { AnalysisBarrier } from "./analysis-barrier.js";
import { analysisStop } from "./analysis-stop.js";
import { layoutIdentity } from "./layout-queries.js";
import type { BodyFacts, DeclaredInputSlots, ExecutionEntryPlacementAt, ExecutionDispatchAt, ExecutionDispatchSelection, MetadataRecord, ObservationSourceEvidence, ProjectedCellProof, SuspensionEvidence,
  RelationalOwner, Summary, SummaryKey } from "../ir-facts/contract.js";
import { admitArtifactIdentity, admitSummaryIdentity, summaryKey } from "../ir-facts/index.js";

const noSuspensionEvidence: SuspensionEvidence = { execution: null, events: [], handles: [] };

function fail(message: string): never {
  return throwInvariant({ owner: "pipeline", query: null, origin: null, message });
}

const compareText = (left: string, right: string): number => left < right ? -1 : left > right ? 1 : 0;

function storageKey(declaration: ItemNodeRef): string {
  return encodeKey([declaration.owner, declaration.node]);
}

function memberKey(instance: BodyInstance, occurrence: TirMemberOccurrence): string | null {
  return occurrence.kind === "selection" ? encodeKey([instanceKey(instance), occurrence.node, occurrence.ordinal]) : null;
}

function finalContext(inputs: HostAnalysisInputs, typed: TypedSourceBarrier, analysis: AnalysisBarrier, program: HostProgram,
  image: ProgramIdentityImage, evidence: ProgramEvidence, conditionRefusal: CallerRefusal, resources: ProgramVerificationWork,
  account: DataflowAccount, selectedNativeFactsKey: string,
): DataflowResult<ProgramVerificationContext> | NonNullable<ReturnType<typeof admitProgramReadyRow>> {
  const admit = (records: number) => admitProgramReadyRow(resources, 1, records);
  const setup = admit(15);
  if (setup !== null) return setup;
  const checked = new Map<ModuleId, ProgramEvidence["checked"][number]>();
  const tirInputs = new Map<ModuleId, TirVerifierInput>();
  const declarations = new Map<DefId, InferenceDeclaration>();
  const signatures = new Map<string, SigId>();
  const storage = new Map<string, TyId | null>();
  const members = new Map<string, TirMemberEvidence>();
  const typedBodies = new Map<string, TirBody>();
  let placementInstances: Map<string, BodyInstance> | null = null;
  let reachedExecutions: Map<string, Execution> | null = null;
  let layoutOperands: Map<string, Expression<TypedPhase>> | null = null;
  const requiredEntries = new Map<string, readonly number[]>();
  const graphs = new Map<string, MirBody>();
  const bodyValues = new Map<string, BodyFacts>();
  const summaries = new Map<string, Summary>();
  let projectedBodies: Map<string, readonly ProjectedCellProof[]> | null = null;
  let projectedSummaries: Map<string, readonly ProjectedCellProof[]> | null = null;
  const scopes = new Map<string, readonly BindingScope[] | null>();
  const moduleScopes = new Map<ModuleId, readonly BindingScope[] | null>();
  const types = program.index.types;
  for (let position = 0; position < evidence.checked.length; position += 1) {
    const stop = admit(1);
    if (stop !== null) return stop;
    const entry = evidence.checked[position];
    if (entry === undefined) return fail("Publication evidence retains every original checked module.");
    checked.set(entry.module.module, entry);
  }
  for (let position = 0; position < evidence.signatures.length; position += 1) {
    const stop = admit(1);
    if (stop !== null) return stop;
    const row = evidence.signatures[position];
    if (row === undefined) return fail("Publication evidence retains every actual placed signature answer.");
    const request = row.request;
    if (request !== null) {
      const admission = chargeWork(account, request.definition.length) ?? admitArtifactIdentity(request.bindings, account);
      if (admission !== null) return admission;
      const key = signatureRequestKey(request);
      const previous = signatures.get(key);
      if (previous !== undefined && previous !== row.signature) return fail("An exact placement request must retain one original answer.");
      signatures.set(key, row.signature);
    }
  }
  for (let position = 0; position < evidence.storage.length; position += 1) {
    const stop = admit(1);
    if (stop !== null) return stop;
    const row = evidence.storage[position];
    if (row === undefined) return fail("Publication evidence retains every actual qualified storage row.");
    const keyWork = chargeWork(account, row.declaration.owner.length);
    if (keyWork !== null) return keyWork;
    storage.set(storageKey(row.declaration), row.storage);
  }
  for (let position = 0; position < evidence.members.length; position += 1) {
    const stop = admit(1);
    if (stop !== null) return stop;
    const row = evidence.members[position];
    if (row === undefined) return fail("Publication evidence retains every actual qualified member inventory.");
    const identity = chargeWork(account, row.instance.body.length) ?? admitArtifactIdentity(row.instance.bindings, account);
    if (identity !== null) return identity;
    const key = memberKey(row.instance, row.occurrence);
    if (key !== null) members.set(key, row);
  }
  const operands = evidence.layoutOperands;
  if (operands !== null) for (let position = 0; position < operands.length; position += 1) {
    const read = admit(layoutOperands === null ? 2 : 1);
    if (read !== null) return read;
    const row = operands[position];
    if (row === undefined) return fail("The final verified geometry inventory is dense.");
    const { instance, root } = row;
    const identity = chargeWork(account, instance.body.length) ?? admitArtifactIdentity(instance.bindings, account);
    if (identity !== null) return identity;
    const key = instanceKey(instance);
    if (layoutOperands?.has(key) === true) return fail("A geometry instance retains one verified ready root.");
    (layoutOperands ??= new Map()).set(key, root);
  }
  const scopedNode = (reference: SourceNodeRef) => {
    const source = typed.sourceNodeOf(reference);
    return source === null ? null : checked.get(source.origin.module)?.syntax.nodeOf(source) ?? null;
  };
  const bodyOf = (instance: BodyInstance) => typedBodies.get(instanceKey(instance)) ?? null;
  const declarationOf = (definition: DefId) => declarations.get(definition) ?? null;
  for (let position = 0; position < typed.source.modules.length; position += 1) {
    const admission = admit(4);
    if (admission !== null) return admission;
    const original = typed.source.modules[position];
    if (original === undefined) return fail("Publication proof requires its original checked source inventory.");
    const module = original.module.module;
    const checkedImage = checked.get(module);
    const originalTir = typed.verifierOf(module);
    if (checkedImage === undefined || originalTir === null) return fail("The final chapter needs its actual checked and typed owners.");
    const tree = image.treeOf(originalTir.module.tree);
    if (tree === null) return fail("The actual typed root was not transported into this Program.");
    const rootDeclaration = checkedImage.module.tree.tsonic.definition;
    const rootScope = originalTir.declarationOf(rootDeclaration);
    if (rootScope === null) return fail("The actual checked module root needs its completed declaration evidence.");
    declarations.set(rootDeclaration, rootScope);
    const originalModuleScopes = originalTir.bindingScopesOf<DataflowStop>({ kind: "module", module }, originalTir.module, null);
    if (originalModuleScopes.kind !== "complete") return originalModuleScopes.stop;
    moduleScopes.set(module, originalModuleScopes.scopes);
    const bodies: TirBody[] = [];
    for (let index = 0; index < originalTir.module.bodies.length; index += 1) {
      const stop = admit(3);
      if (stop !== null) return stop;
      const originalBody = originalTir.module.bodies[index];
      if (originalBody === undefined) return fail("The actual typed body inventory is dense.");
      if (typed.constantEntriesOf(originalBody) !== null || originalBody.bindings.kind === "instantiated" && typed.layoutOnly(originalBody)) continue;
      const body = image.tirOf(originalBody);
      if (body === null) return fail("The actual typed body has no final identity-domain image.");
      const identity = chargeWork(account, body.body.length) ?? admitArtifactIdentity(body.bindings, account);
      if (identity !== null) return identity;
      const key = instanceKey({ body: body.body, bindings: body.bindings });
      const originalIdentity = chargeWork(account, originalBody.body.length) ?? admitArtifactIdentity(originalBody.bindings, account);
      if (originalIdentity !== null) return originalIdentity;
      const originalInstance = { body: originalBody.body, bindings: originalBody.bindings };
      if (originalBody.bindings.kind === "instantiated") {
        const keep = admit(1);
        if (keep !== null) return keep;
        const provided = originalTir.requiredEntriesOf(originalInstance);
        if (provided === null) return fail("A selected final body requires its actual independently sealed entries.");
        requiredEntries.set(key, provided);
        if (typed.required.entryPlacementCoverage !== null) {
          const retain = admit(placementInstances === null ? 3 : 1);
          if (retain !== null) return retain;
          (placementInstances ??= new Map()).set(key, originalInstance);
        }
      }
      const originalScopes = originalTir.bindingScopesOf<DataflowStop>({ kind: "body", instance: originalInstance }, originalBody, null);
      if (originalScopes.kind !== "complete") return originalScopes.stop;
      scopes.set(key, originalScopes.scopes);
      typedBodies.set(key, body);
      bodies.push(body);
    }
    for (let index = 0; index < original.module.items.length; index += 1) {
      const stop = admit(2);
      if (stop !== null) return stop;
      const item = original.module.items[index];
      if (item === undefined) return fail("The actual declaration inventory is dense.");
      const sourceNode = original.nodes[item.node];
      const old = originalTir.declarationOf(item.definition);
      if (old === null || sourceNode === undefined) return fail("Publication proof needs the actual checked declaration answer.");
      const node = checkedImage.syntax.nodeOf(sourceNode);
      if (node === null) return fail("The actual checked declaration syntax was not transported.");
      const payload = node.tsonic;
      declarations.set(item.definition, { scope: old.scope, parameterCount: old.parameterCount, family: old.family,
        endpoints: payload !== null && "signatures" in payload ? payload.signatures : [] });
    }
    tirInputs.set(module, { ...originalTir, source: checkedImage.module, module: { module, tree, bodies }, types,
      declarationOf, nodeOf: scopedNode, bodyOf, requiredEntriesOf: instance => requiredEntries.get(instanceKey(instance)) ?? null,
      checkedBodyOf: (body, take) => {
        const source = originalTir.checkedBodyOf(body, take);
        if (source.kind !== "complete" || source.value === null) return source;
        const admitted = take({ kind: "native-signature-proof", work: 3, records: 0 });
        if (admitted !== null) return { kind: "resource-stop", stop: admitted };
        const owner = checked.get(source.value.root.origin.module);
        const root = owner?.syntax.nodeOf(source.value.root);
        if (owner !== undefined && root != null) {
          const bodies = owner.module.bodies;
          for (let position = 0; position < bodies.length; position += 1) {
            const row = take({ kind: "row" });
            if (row !== null) return { kind: "resource-stop", stop: row };
            const actual = bodies[position];
            if (actual?.root === root) return { kind: "complete", value: actual };
          }
        }
        return { kind: "complete", value: null };
      },
      layoutOperandOf: instance => layoutOperands?.get(instanceKey(instance)) ?? null,
      immutableInitializerOf: (item, take) => {
        const original = originalTir.immutableInitializerOf?.(item, take);
        if (original?.kind === "resource-stop") return original;
        if (original?.value == null) return { kind: "complete", value: null };
        const room = take(2, 1);
        if (room !== null) return { kind: "resource-stop", stop: room };
        const { module, declaration, node, root, body } = original.value;
        const source = checked.get(module);
        const placed = source?.syntax.nodeOf(declaration);
        const expression = source?.syntax.nodeOf(root);
        return { kind: "complete", value: placed?.kind !== "VariableDeclaration" || expression == null
          ? null : { module, declaration: placed, node, root: expression, body } };
      },
      bindingScopesOf: target => ({ kind: "complete", scopes: target.kind === "module"
        ? moduleScopes.get(target.module) ?? null : scopes.get(instanceKey(target.instance)) ?? null }),
      staticStorageOf: declaration => storage.get(storageKey(declaration)) ?? null,
      memberTableOf: (instance, occurrence) => {
        const key = memberKey(instance, occurrence);
        return key === null ? null : members.get(key) ?? null;
      },
    });
  }
  const originalGraphs = analysis.mir.values();
  for (let position = 0; position < analysis.mir.size; position += 1) {
    const stop = admit(1);
    if (stop !== null) return stop;
    const original = originalGraphs.next();
    if (original.done) return fail("The retained analysis graph inventory is dense.");
    const mapped = image.mirOf(original.value);
    if (mapped === null) return fail("The actual analyzed MIR graph was not transported.");
    const identity = chargeWork(account, mapped.body.length) ?? admitArtifactIdentity(mapped.bindings, account);
    if (identity !== null) return identity;
    graphs.set(instanceKey({ body: mapped.body, bindings: mapped.bindings }), mapped);
  }
  const projectExit = (original: RelationalOwner, mapped: RelationalOwner, key: string): ReturnType<typeof admitProgramReadyRow> => {
    const reader = analysis.verification.projectedExitOf;
    if (reader === undefined) return null;
    const qualify: SummaryKey = original.kind === "body" ? { kind: "body", execution: original.execution } : original.key;
    const paid = admitSummaryIdentity(qualify, account) ?? admit(0);
    if (paid !== null) return paid;
    const source = reader(original);
    if (source === null || source.length === 0) return null;
    const final = mapped.kind === "body" ? mapped.execution : mapped.key.kind === "body" ? mapped.key.execution : null;
    if (final === null || qualify.kind !== "body") return fail("Projected exits need their exact original and final body execution.");
    const current = mapped.kind === "body" ? projectedBodies : projectedSummaries;
    const setup = admit(current === null ? 3 : 2);
    if (setup !== null) return setup;
    const rows: ProjectedCellProof[] = [];
    for (let position = 0; position < source.length; position += 1) {
      const read = admit(3);
      if (read !== null) return read;
      const fact = source[position];
      if (fact === undefined || fact.row.occurrence.execution !== qualify.execution)
        return fail("A projected completion belongs to the actual original execution.");
      const { occurrence } = fact.row;
      let operation = occurrence.source;
      if (operation.kind !== "write") {
        const identity = admitSummaryIdentity(operation.summary, account) ?? admit(1);
        if (identity !== null) return identity;
        const selected = analysis.verification.summaryOf(operation.summary);
        const transported = selected === null ? null : image.summaryOf(selected);
        if (transported === null) return fail("Placed projected contents retain the actual independently selected callee image.");
        operation = operation.kind === "initializer"
          ? { kind: "initializer", summary: transported.key, place: operation.place }
          : { kind: "application", summary: transported.key, cell: operation.cell };
      }
      rows.push({ row: { ...fact.row, occurrence: { ...occurrence, execution: final, source: operation } },
        onReturn: fact.onReturn, onUnwind: fact.onUnwind });
    }
    const table = current ?? new Map<string, readonly ProjectedCellProof[]>();
    table.set(key, rows);
    if (mapped.kind === "body") projectedBodies = table;
    else projectedSummaries = table;
    return null;
  };
  const originalFacts = analysis.facts.values();
  for (let position = 0; position < analysis.facts.size; position += 1) {
    const stop = admit(1);
    if (stop !== null) return stop;
    const row = originalFacts.next();
    if (row.done) return fail("The retained Facts inventory is dense.");
    const mapped = image.factsOf(row.value);
    if (mapped === null || analysis.verification.executionValuesOf(row.value.execution) !== row.value)
      return fail("The final Facts arena needs exact independent original execution ownership.");
    const identity = admitSummaryIdentity({ kind: "body", execution: mapped.execution }, account);
    if (identity !== null) return identity;
    const key = executionKey(mapped.execution);
    const projected = projectExit({ kind: "body", execution: row.value.execution }, { kind: "body", execution: mapped.execution }, key);
    if (projected !== null) return projected;
    bodyValues.set(key, mapped);
  }
  const originalSummaries = analysis.summaries.values();
  let suspensionEvidence: Map<string, SuspensionEvidence> | null = null;
  if (analysis.suspensionEvidence !== null) {
    const setup = admit(1);
    if (setup !== null) return setup;
    suspensionEvidence = new Map();
    const originals = analysis.suspensionEvidence.entries();
    for (let index = 0; index < analysis.suspensionEvidence.size; index++) {
      const read = admit(1);
      if (read !== null) return read;
      const next = originals.next();
      if (next.done) return fail("Reached suspensions retain their original stable executions.");
      const [key, witnesses] = next.value;
      const original = analysis.facts.get(key);
      const mapped = original === undefined ? null : image.factsOf(original);
      if (mapped === null || witnesses.execution === null || original?.execution !== witnesses.execution)
        return fail("A suspension witness requires the final image of its independently analyzed execution.");
      const identity = admitSummaryIdentity({ kind: "body", execution: mapped.execution }, account);
      if (identity !== null) return identity;
      const keep = admit(1);
      if (keep !== null) return keep;
      suspensionEvidence.set(executionKey(mapped.execution), { execution: mapped.execution, events: witnesses.events, handles: witnesses.handles });
    }
  }
  let declaredInputs: Map<string, DeclaredInputSlots> | null = null;
  for (let position = 0; position < analysis.summaries.size; position += 1) {
    const stop = admit(1);
    if (stop !== null) return stop;
    const row = originalSummaries.next();
    if (row.done || "kind" in row.value.value) return fail("The retained stable Summary inventory is complete.");
    const original = row.value.value;
    const mapped = image.summaryOf(original);
    if (mapped === null || analysis.verification.summaryOf(original.key) !== original
      || analysis.verification.arenaOf({ kind: "summary", key: original.key }) !== original.arena)
      return fail("Final Summary evidence needs exact independent original summary ownership.");
    const identity = admitSummaryIdentity(mapped.key, account);
    if (identity !== null) return identity;
    const key = summaryKey(mapped.key);
    const projected = projectExit({ kind: "summary", key: original.key }, { kind: "summary", key: mapped.key }, key);
    if (projected !== null) return projected;
    if (original.key.kind === "declared") {
      const read = admitSummaryIdentity(original.key, account) ?? admit(declaredInputs === null ? 2 : 1);
      if (read !== null) return read;
      const slots = analysis.verification.declaredInputsOf(original.key);
      if (slots === null || mapped.key.kind !== "declared") return fail("A final declared Summary requires its actual receiver and capture inventory.");
      declaredInputs ??= new Map();
      declaredInputs.set(key, slots);
    } else if (typed.required.dispatchCoverage !== null || typed.required.entryPlacementCoverage !== null) {
      if (mapped.key.kind !== "body") return fail("The final execution retains its actual body effect identity.");
      const kept = admit(reachedExecutions === null ? 2 : 1);
      if (kept !== null) return kept;
      (reachedExecutions ??= new Map()).set(key, original.key.execution);
    }
    summaries.set(key, mapped);
  }
  const initialization = image.initializationOf(analysis.initialization);
  if (initialization === null) return fail("Final verification needs its actual retained initialization proof.");
  let metadata: Map<string, MetadataRecord> | null = null;
  for (let index = 0; index < analysis.metadata.length; index += 1) {
    const stop = admit(metadata === null ? 2 : 1);
    if (stop !== null) return stop;
    const original = analysis.metadata[index];
    if (original === undefined) return fail("The verified original metadata inventory is dense.");
    const originalIdentity = chargeWork(account, original.key.definition.length) ?? admitArtifactIdentity(original.key.bindings, account);
    if (originalIdentity !== null) return originalIdentity;
    const projected = image.metadataOf(original);
    if (projected === null || analysis.verification.metadataOf(original.key) !== original)
      return fail("Final metadata needs its independently produced original descriptor record and exact projection.");
    const finalIdentity = chargeWork(account, projected.key.definition.length) ?? admitArtifactIdentity(projected.key.bindings, account);
    if (finalIdentity !== null) return finalIdentity;
    const key = layoutIdentity(projected.key);
    if (metadata?.has(key) === true) return fail("Final metadata has one record per actual descriptor identity.");
    (metadata ??= new Map()).set(key, projected);
  }
  let observationEvidence: Map<string, { readonly values: Map<NodeId, ObservationSourceEvidence>; readonly scopes: readonly BindingScope[] }> | null = null;
  if (analysis.metadata.length !== 0) for (const original of analysis.observations.values()) {
    const rowRead = chargeWork(account, 1);
    if (rowRead !== null) return rowRead;
    if (original.rows.length === 0) continue;
    const mapped = image.observationsOf(original);
    if (mapped === null) return fail("Final observation evidence requires its actual admitted observation owner.");
    const keyRead = chargeWork(account, mapped.instance.body.length) ?? admitArtifactIdentity(mapped.instance.bindings, account);
    if (keyRead !== null) return keyRead;
    const sourceRead = chargeWork(account, original.instance.body.length) ?? admitArtifactIdentity(original.instance.bindings, account);
    if (sourceRead !== null) return sourceRead;
    const scopes = analysis.verification.sourceBindingScopesOf({ kind: "observations", instance: original.instance });
    if (scopes === null || scopes.length !== original.rows.length) return fail("The actual observation binding scopes retain the original vector.");
    const setup = admit(observationEvidence === null ? 4 : 3);
    if (setup !== null) return setup;
    const bodies = new Map<NodeId, ObservationSourceEvidence>();
    (observationEvidence ??= new Map()).set(instanceKey(mapped.instance), { values: bodies, scopes });
    for (let index = 0; index < original.rows.length; index += 1) {
      const admission = admit(1);
      if (admission !== null) return admission;
      const row = original.rows[index];
      if (row === undefined) return fail("The actual observation evidence vector is dense.");
      const proof = analysis.verification.observationSourceOf(account, original.instance, row.node);
      if (proof.kind !== "complete") return proof;
      if (proof.value === null) return fail("An observation retains its independently completed source evidence.");
      bodies.set(row.node, proof.value);
    }
  }
  const signatureIdOf = (definition: DefId, endpoint: SignatureRecord["kind"], ordinal: number, bindings: BodyInstance["bindings"]): SigId | null =>
    signatures.get(signatureRequestKey({ definition, endpoint, ordinal, bindings })) ?? null;
  const pairedCallers = reachedExecutions;
  const pairedEntries = placementInstances;
  const originalExecution = (meter: DataflowAccount, execution: Execution): DataflowResult<Execution | null> => {
    const key = { kind: "body", execution } satisfies SummaryKey;
    const read = admitSummaryIdentity(key, meter);
    if (read !== null) return read;
    return { kind: "complete", value: pairedCallers?.get(summaryKey(key)) ?? null };
  };
  const finalExecution = (meter: DataflowAccount, key: SummaryKey, signature: SigId | null):
    DataflowResult<ExecutionDispatchSelection> => {
    const lookup = admitSummaryIdentity(key, meter);
    if (lookup !== null) return lookup;
    const original = analysis.verification.summaryOf(key);
    const final = original === null ? null : image.summaryOf(original);
    if (final === null || final.key.kind !== key.kind || original === null || signature !== null && original.signature !== signature)
      return fail("A reached execution retains its actual final Summary image.");
    const retain = chargeResultEntries(meter, 1);
    return retain ?? { kind: "complete", value: { target: final.key, signature: final.signature } };
  };
  const dispatchAt: ExecutionDispatchAt = typed.required.dispatchCoverage === null ? analysis.verification.dispatchAt : (meter, execution, at, role) => {
    const caller = originalExecution(meter, execution);
    if (caller.kind !== "complete") return caller;
    if (caller.value === null) return { kind: "complete", value: null };
    const reached = typed.required.dispatchAt(meter, caller.value, at, role);
    if (reached.kind !== "complete" || reached.value === null) return reached;
    return finalExecution(meter, reached.value.target, reached.value.signature);
  };
  const entryPlacementAt: ExecutionEntryPlacementAt = pairedEntries === null ? analysis.verification.entryPlacementAt : (meter, execution, at, entry) => {
    const caller = originalExecution(meter, execution);
    if (caller.kind !== "complete" || caller.value === null) return caller;
    const paid = chargeWork(meter, 1 + entry.instance.body.length) ?? admitArtifactIdentity(entry.instance.bindings, meter);
    if (paid !== null) return paid;
    const instance = pairedEntries.get(instanceKey(entry.instance));
    if (instance === undefined) return { kind: "complete", value: null };
    const retained = chargeResultEntries(meter, 1);
    if (retained !== null) return retained;
    const reached = typed.required.entryPlacementAt(meter, caller.value, at, { instance, provided: entry.provided });
    if (reached.kind !== "complete" || reached.value === null) return reached;
    const final = finalExecution(meter, { kind: "body", execution: reached.value }, null);
    if (final.kind !== "complete") return final;
    return final.value.target.kind === "body" ? { kind: "complete", value: final.value.target.execution }
      : fail("A body placement retains its actual final body execution.");
  };
  return { kind: "complete", value: {
    initialization, nativeFactsKey: selectedNativeFactsKey, selectedNativeFacts: inputs.snapshot.nativeFacts, resources,
    conditionRefusal, mirVerification: inputs.limits.mirVerification,
    modulePathOf: module => { const path = decodeModuleId(module); return path.kind === "decoded" ? path.value : null; },
    definitionPathOf: definition => typed.source.definitionPaths.get(definition) ?? null,
    tirOf: module => tirInputs.get(module) ?? null,
    signatureIdOf,
    facts: { ...analysis.verification, types, nodeExists: reference => scopedNode(reference) !== null,
      metadataOf: key => metadata?.get(layoutIdentity(key)) ?? null,
      observationSourceOf: (meter, instance, node) => {
        const paid = chargeWork(meter, instance.body.length) ?? admitArtifactIdentity(instance.bindings, meter);
        return paid ?? { kind: "complete", value: observationEvidence?.get(instanceKey(instance))?.values.get(node) ?? null };
      },
      sourceBindingScopesOf: target => target.kind === "observations" ? observationEvidence?.get(instanceKey(target.instance))?.scopes ?? null
        : analysis.verification.sourceBindingScopesOf(target),
      tirBody: instance => bodyOf(instance) ?? fail("An exact final Facts owner requires its actual typed body."),
      mirBody: instance => graphs.get(instanceKey(instance)) ?? null,
      dispatchAt,
      entryPlacementAt,
      signatureIdOf: request => signatureIdOf(request.definition, request.endpoint, request.ordinal, request.bindings),
      suspensionEvidenceOf: execution => {
        const key = executionKey(execution);
        return bodyValues.has(key) ? suspensionEvidence?.get(key) ?? noSuspensionEvidence : null;
      },
      executionValuesOf: execution => bodyValues.get(executionKey(execution)) ?? null,
      arenaOf: owner => owner.kind === "body" ? bodyValues.get(executionKey(owner.execution))?.arena ?? null
        : summaries.get(summaryKey(owner.key))?.arena ?? null,
      summaryOf: key => summaries.get(summaryKey(key)) ?? null,
      ...(analysis.verification.projectedExitOf === undefined ? {} : { projectedExitOf: (owner: RelationalOwner) => owner.kind === "body"
        ? projectedBodies?.get(executionKey(owner.execution)) ?? null : projectedSummaries?.get(summaryKey(owner.key)) ?? null }),
      captureCount: key => bodyOf(key.execution.instance)?.captures.length ?? null,
      declaredInputsOf: key => declaredInputs?.get(summaryKey(key)) ?? null,
    },
  } };
}

export function publishHostProgram(inputs: HostAnalysisInputs, typed: TypedSourceBarrier,
  analysis: AnalysisBarrier, account: DataflowAccount): Result<HostProgram> {
  const { source } = typed;
  const unit = { query: "AnalyzeHostProgram", key: inputs.snapshot.source.input.packages.fingerprint };
  const bodies: BodyRecord[] = [];
  const modules: ModuleBodies[] = [];
  const signatures = new Map<string, SignatureRecord>();
  for (const module of typed.modules.values()) {
    const published: ModuleBodies["bodies"][number][] = [];
    for (const tir of module.bodies) {
      if (typed.constantEntriesOf(tir) !== null || tir.bindings.kind === "instantiated" && typed.layoutOnly(tir)) continue;
      const instance = { body: tir.body, bindings: tir.bindings };
      const common = { instance, module: module.module, owner: tir.owner, root: tir.root.id };
      if (tir.bindings.kind === "parametric") {
        bodies.push({ ...common, kind: "template" });
        published.push({ kind: "template", instance, tir });
      } else {
        const identity = instanceKey(instance);
        const mir = analysis.mir.get(identity);
        const observations = analysis.observations.get(identity);
        const entries = typed.required.entriesByInstance.get(identity);
        if (mir === undefined || observations === undefined || entries === undefined)
          return fail("A selected publication requires its actual verified MIR and completed observations.");
        const inventory = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
        if (inventory !== null) return analysisStop(inventory, unit);
        const facts: BodyFacts[] = [];
        for (let position = entries.provided.length - 1; position >= 0; position -= 1) {
          const row = chargeWork(account, 1);
          if (row !== null) return analysisStop(row, unit);
          const provided = entries.provided[position];
          const ordinals = provided === undefined ? undefined : entries.operationOrdinals.get(provided);
          if (ordinals === undefined) return fail("The selected entry retains its actual demanded executions.");
          const count = typeof ordinals === "number" ? 1 : ordinals.length;
          for (let index = 0; index < count; index += 1) {
            const paid = (index === 0 ? null : chargeWork(account, 1)) ?? chargeResultEntries(account, 1);
            if (paid !== null) return analysisStop(paid, unit);
            const ordinal = typeof ordinals === "number" ? ordinals : ordinals[index];
            const operation = ordinal === undefined ? undefined : typed.required.operations[ordinal];
            if (operation?.kind !== "body") return fail("A body entry requires an actual reached body execution.");
            const work = admitSummaryIdentity(operation, account);
            if (work !== null) return analysisStop(work, unit);
            facts.push(analysis.facts.get(executionKey(operation.execution))
              ?? fail("A selected execution requires its actual verified stable Facts projection."));
          }
        }
        bodies.push({ ...common, kind: "selected", mirLocalCount: mir.locals.length, mirConstantCount: mir.constants.length,
          mirPlaceCount: mir.places.length, mirBlockCount: mir.blocks.length });
        published.push({ kind: "selected", instance, tir, mir, observations, facts });
      }
      const placed = typed.placedSignatureOf(instance);
      if (placed === null) return fail("Each published TIR body needs its actual placed signature answer.");
      const request = placed.request;
      if (request !== null) {
        const common = { definition: request.definition, bindings: request.bindings, ordinal: request.ordinal, signature: placed.signature.id };
        const record: SignatureRecord = request.endpoint === "api-body" ? { ...common, kind: "api-body", body: tir.body }
          : { ...common, kind: request.endpoint };
        signatures.set(signatureRequestKey(request), record);
      }
    }
    const original = typed.verifierOf(module.module);
    if (original === null) return fail("The published chapter requires its actual checked source.");
    modules.push({ module: module.module, tree: module.tree, callableFamilies: original.source.callableFamilies, bodies: published });
  }
  const declared = typed.required.declaredPlacements;
  if (declared !== null) {
    const placements = declared.entries();
    for (let position = 0; position < declared.size; position += 1) {
      const read = chargeWork(account, 1);
      if (read !== null) return analysisStop(read, unit);
      const row = placements.next();
      if (row.done) return fail("The retained declared signature inventory is dense.");
      const [key, { request, signature }] = row.value;
      if (request.endpoint !== "api-signature") return fail("A declared execution retains its bodyless API signature.");
      const previous = signatures.get(key);
      if (previous !== undefined) {
        if (previous.signature !== signature.id) return fail("One selected declared signature request retains one actual answer.");
        continue;
      }
      const keep = chargeResultEntries(account, 2);
      if (keep !== null) return analysisStop(keep, unit);
      signatures.set(key, { definition: request.definition, bindings: request.bindings, ordinal: request.ordinal,
        signature: signature.id, kind: request.endpoint });
    }
  }
  modules.sort((left, right) => compareText(left.module, right.module));
  const selectedNativeFactsKey = nativeFactsKey(inputs.snapshot.nativeFacts);
  const index: ProgramIndex = {
    schema: 1, nativeFactsKey: selectedNativeFactsKey, rootPackage: inputs.snapshot.source.input.packages.rootPackage,
    packages: inputs.snapshot.source.input.packages.packages.map(record => ({ id: record.id, name: record.name,
      packageRoot: record.packageRoot, sourceRoot: record.sourceRoot,
      dependencies: record.dependencies.flatMap(dependency => dependency.resolved === null ? [] : [dependency.resolved]).sort(compareText), exports: record.exports })),
    modules: source.modules.map(({ module }) => {
      const decoded = decodeModuleId(module.module);
      if (decoded.kind !== "decoded") return fail("A checked module retains its actual qualified package identity.");
      const items = [...module.items, { definition: module.tree.tsonic.definition, node: module.tree.id }]
        .sort((left, right) => compareText(left.definition, right.definition));
      return { module: module.module, package: decoded.value.package, items, exports: module.exports,
        bindings: module.bindings, checkerDiagnostics: module.checkerDiagnostics };
    }), types: viewTypes(source.types), signatures: [...signatures.values()],
    bodies, dependencyInventory: analysis.inventory, metadata: analysis.metadata, constants: analysis.constants,
    summaries: [],
    diagnostics: orderDiagnostics(typed.database.diagnostics()),
    initialization: analysis.initialization,
  };
  const conditionRefusal: CallerRefusal = { kind: "refused", diagnostics: [resourceLimitDiagnostic({ owner: "pipeline",
    limit: "condition alternatives", maximum: inputs.limits.analyses.maximumConditionAlternatives, site: { kind: "none" },
    unit: { request: unit, position: { kind: "result" } } })] };
  const summaryRows = [];
  const summaryAnswers = analysis.summaries.values();
  for (let position = 0; position < analysis.summaries.size; position += 1) {
    const stop = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
    if (stop !== null) return analysisStop(stop, unit);
    const answer = summaryAnswers.next();
    if (answer.done || "kind" in answer.value.value) return fail("Publication uses only actual completed stable summary answers.");
    summaryRows.push(answer.value.value);
  }
  const publication = exportTypes(source.types, inputs.limits.instantiation);
  const refusal = (limit: string, maximum: number): Result<HostProgram> => ({ kind: "refused", diagnostics: [resourceLimitDiagnostic({
    owner: "ir-program", limit, maximum, site: { kind: "none" }, unit: { request: unit, position: { kind: "result" } },
  })] });
  if (publication.kind === "resource-limit") return refusal(publication.dimension, publication.maximum);
  const resources = createProgramVerificationWork(inputs.limits.instantiation, account);
  const projected = canonicalizeProgram({ index: { ...index, summaries: summaryRows }, modules }, publication.value, resources,
    { kind: "with-evidence", read: typed.programEvidence });
  if (projected.kind === "refused") return projected;
  if (projected.kind === "resource-limit") return refusal(projected.dimension, projected.maximum);
  if (projected.kind === "evidence-input-stop") return analysisStop(projected.stop, unit);
  if (projected.mode !== "with-evidence") return fail("Publication requires its actual independent verification evidence.");
  const ready = finalContext(inputs, typed, analysis, projected.value, projected.image, projected.evidence, conditionRefusal,
    resources, account, selectedNativeFactsKey);
  if (ready.kind !== "complete") {
    if (ready.kind === "resource-limit" && ready.dimension === "created-records") return refusal(ready.dimension, ready.maximum);
    return analysisStop(ready, unit);
  }
  const context = ready.value;
  const final = projected.value;
  const verifiedIndex = verifyProgramIndex(final.index, context);
  if (verifiedIndex.kind === "refused") return verifiedIndex;
  if (verifiedIndex.kind === "resource-limit") return { kind: "refused", diagnostics: [resourceLimitDiagnostic({ owner: "pipeline",
    limit: verifiedIndex.dimension, maximum: verifiedIndex.maximum, site: { kind: "none" },
    unit: { request: unit, position: { kind: "result" } } })] };
  if (verifiedIndex.violations.length !== 0) {
    const first = verifiedIndex.violations[0];
    return fail(`The actual Program index violates ${first?.rule}: ${first?.detail[0]?.kind === "text" ? first.detail[0].value : ""}.`);
  }
  for (const module of final.modules) {
    const result = verifyModuleBodies(final.index, module, context);
    if (result.kind === "refused") return result;
    if (result.kind === "resource-limit") return { kind: "refused", diagnostics: [resourceLimitDiagnostic({ owner: "pipeline",
      limit: result.dimension, maximum: result.maximum, site: { kind: "none" }, unit: { request: unit, position: { kind: "result" } } })] };
    if (result.violations.length !== 0) {
      const first = result.violations[0];
      return fail(`The actual Program publication violates ${first?.rule}: ${first?.detail[0]?.kind === "text" ? first.detail[0].value : ""}.`);
    }
  }
  return { kind: "ok", diagnostics: final.index.diagnostics, value: final };
}
