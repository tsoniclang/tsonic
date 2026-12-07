import type { DataflowAccount } from "../dataflow/contract.js";
import { chargeResultEntries, chargeWork } from "../dataflow/index.js";
import type { Result } from "../diag/contract.js";
import { orderDiagnostics, throwInvariant } from "../diag/index.js";
import { decodeModuleId } from "../ids/index.js";
import type { BodyRecord, HostProgram, ModuleBodies, ProgramIndex, SignatureRecord } from "../ir-program/contract.js";
import { executionKey, instanceKey, nativeFactsKey, signatureRequestKey, viewTypes } from "../ir-types/index.js";
import type { HostAnalysisInputs } from "./contract.js";
import type { TypedSourceBarrier } from "./typed-barrier.js";
import type { AnalysisBarrier } from "./analysis-barrier.js";
import { analysisStop } from "./analysis-stop.js";
import type { BodyFacts, Summary } from "../ir-facts/contract.js";
import { admitSummaryIdentity } from "../ir-facts/index.js";

function fail(message: string): never {
  return throwInvariant({ owner: "pipeline", query: null, origin: null, message });
}

const compareText = (left: string, right: string): number => left < right ? -1 : left > right ? 1 : 0;

export function publishHostProgram(inputs: HostAnalysisInputs, typed: TypedSourceBarrier,
  analysis: AnalysisBarrier, account: DataflowAccount): Result<HostProgram> {
  const unit = { query: "AnalyzeHostProgram", key: inputs.snapshot.source.input.packages.fingerprint };
  const setup = chargeWork(account, 1) ?? chargeResultEntries(account, 4);
  if (setup !== null) return analysisStop(setup, unit);
  const { source } = typed;
  const bodies: BodyRecord[] = [];
  const modules: ModuleBodies[] = [];
  const signatures = new Map<string, SignatureRecord>();
  for (const module of typed.modules.values()) {
    const chapter = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
    if (chapter !== null) return analysisStop(chapter, unit);
    const published: ModuleBodies["bodies"][number][] = [];
    for (let position = 0; position < module.bodies.length; position += 1) {
      const read = chargeWork(account, 1);
      if (read !== null) return analysisStop(read, unit);
      const tir = module.bodies[position];
      if (tir === undefined) return fail("A completed typed chapter retains dense body rows.");
      if (typed.constantEntriesOf(tir) !== null || tir.bindings.kind === "instantiated" && typed.layoutOnly(tir)) continue;
      const rows = chargeResultEntries(account, 3);
      if (rows !== null) return analysisStop(rows, unit);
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
          return fail("A selected publication requires its actual lowered MIR and completed observations.");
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
              ?? fail("A selected execution requires its actual stable Facts projection."));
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
        const hold = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
        if (hold !== null) return analysisStop(hold, unit);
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
  const summaryRows: Summary[] = [];
  const summaryAnswers = analysis.summaries.values();
  for (let position = 0; position < analysis.summaries.size; position += 1) {
    const stop = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
    if (stop !== null) return analysisStop(stop, unit);
    const answer = summaryAnswers.next();
    if (answer.done || "kind" in answer.value.value) return fail("Publication uses only actual completed stable summary answers.");
    summaryRows.push(answer.value.value);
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
    summaries: summaryRows,
    diagnostics: orderDiagnostics(typed.database.diagnostics()),
    initialization: analysis.initialization,
  };
  return { kind: "ok", diagnostics: index.diagnostics, value: { index, modules } };
}
