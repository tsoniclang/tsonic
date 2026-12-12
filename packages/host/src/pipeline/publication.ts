import type { DataflowAccount, DataflowResult } from "../dataflow/contract.js";
import { chargeResultEntries, chargeWork, orderRows } from "../dataflow/index.js";
import type { Result } from "../diag/contract.js";
import { throwInvariant } from "../diag/index.js";
import { decodeModuleId } from "../ids/index.js";
import type { HostProgram, ModuleBodies, ProgramIndex, PublishedLayoutValue, SignatureRecord } from "../ir-program/contract.js";
import { admitArtifactIdentity } from "../ir-facts/index.js";
import type { ObservationFact } from "../ir-facts/contract.js";
import { instanceKey, signatureRequestKey, viewTypes } from "../ir-types/index.js";
import type { DefId, LibraryExportIdentity, PackageId } from "../ids/contract.js";
import type { MirBody } from "../ir-mir/contract.js";
import type { HostAnalysisInputs } from "./contract.js";
import type { TypedSourceBarrier } from "./typed-barrier.js";
import type { AnalysisBarrier } from "./analysis-barrier.js";
import { analysisStop } from "./analysis-stop.js";

function fail(message: string): never {
  return throwInvariant({ owner: "pipeline", query: null, origin: null, message });
}

const compareText = (left: string, right: string): number => left < right ? -1 : left > right ? 1 : 0;

function layoutValuesOf(account: DataflowAccount, mir: MirBody,
  observations: readonly ObservationFact[]): DataflowResult<readonly [PublishedLayoutValue, ...PublishedLayoutValue[]] | null> {
  const setup = chargeResultEntries(account, 1);
  if (setup !== null) return setup;
  const settled = new Map<ObservationFact["node"], ObservationFact>();
  for (let index = 0; index < observations.length; index++) {
    const read = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
    if (read !== null) return read;
    const observation = observations[index];
    if (observation === undefined) return fail("A completed observation inventory is dense.");
    const node = observation.node;
    if (settled.has(node)) return fail("A published observation requires its one completed value at the actual source node.");
    settled.set(node, observation);
  }
  let values: [PublishedLayoutValue, ...PublishedLayoutValue[]] | null = null;
  for (let index = 0; index < mir.constants.length; index++) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const constant = mir.constants[index];
    if (constant === undefined || constant.id !== index) return fail("The actual MIR constant inventory is dense.");
    const source = constant.value;
    if (source.kind !== "observation") continue;
    const retain = chargeWork(account, 1) ?? chargeResultEntries(account, values === null ? 3 : 2);
    if (retain !== null) return retain;
    const { at } = source;
    const observation = settled.get(at.node);
    if (at.body !== mir.body || observation?.result !== constant.type)
      return fail("A published layout value must belong to its actual MIR body, node and carrier.");
    const value = { constant: constant.id, value: observation.value };
    if (values === null) values = [value];
    else values.push(value);
  }
  return { kind: "complete", value: values };
}

export function publishHostProgram(inputs: HostAnalysisInputs, typed: TypedSourceBarrier,
  analysis: AnalysisBarrier, account: DataflowAccount): Result<HostProgram> {
  const unit = { query: "AnalyzeHostProgram", key: inputs.snapshot.source.input.packages.fingerprint };
  const setup = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
  if (setup !== null) return analysisStop(setup, unit);
  const { source } = typed;
  const nativeSignatureOf = source.nativeSignatureOf;
  function providerOf(definition: DefId): DataflowResult<LibraryExportIdentity | null> {
    if (nativeSignatureOf !== null) {
      const paid = chargeWork(account, 1 + definition.length);
      if (paid !== null) return paid;
      const signature = nativeSignatureOf(definition);
      if (signature !== null) return { kind: "complete", value: signature };
    }
    if (source.nativePropertyProviderOf === null) return { kind: "complete", value: null };
    const lookup = chargeWork(account, 1 + definition.length);
    return lookup ?? { kind: "complete", value: source.nativePropertyProviderOf(definition) };
  }
  const modules: ModuleBodies[] = [];
  const signatures = new Map<string, SignatureRecord>();
  const moduleRows = typed.modules.values();
  for (let index = 0; index < typed.modules.size; index += 1) {
    const chapter = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
    if (chapter !== null) return analysisStop(chapter, unit);
    const row = moduleRows.next();
    if (row.done) return fail("The typed chapter inventory is dense.");
    const module = row.value;
    const published: ModuleBodies["bodies"][number][] = [];
    for (let position = 0; position < module.bodies.length; position += 1) {
      const read = chargeWork(account, 1);
      if (read !== null) return analysisStop(read, unit);
      const tir = module.bodies[position];
      if (tir === undefined) return fail("A completed typed chapter retains dense body rows.");
      if (typed.constantEntriesOf(tir) !== null || tir.bindings.kind === "instantiated" && typed.layoutOnly(tir)) continue;
      const rows = chargeWork(account, 1 + tir.body.length) ?? admitArtifactIdentity(tir.bindings, account) ?? chargeResultEntries(account, 2);
      if (rows !== null) return analysisStop(rows, unit);
      const instance = { body: tir.body, bindings: tir.bindings };
      const identity = instanceKey(instance);
      if (tir.bindings.kind === "parametric") {
        published.push({ kind: "template", instance, tir });
      } else {
        const mir = analysis.mir.get(identity);
        if (mir === undefined) return fail("A selected publication requires its actual lowered MIR.");
        let layoutValues: readonly [PublishedLayoutValue, ...PublishedLayoutValue[]] | null = null;
        const observations = analysis.observations;
        if (observations !== null) {
          const read = chargeWork(account, 1);
          if (read !== null) return analysisStop(read, unit);
          const actual = observations.get(identity);
          if (actual !== undefined && actual.length !== 0) {
            const projected = layoutValuesOf(account, mir, actual);
            if (projected.kind !== "complete") return analysisStop(projected, unit);
            layoutValues = projected.value;
          }
        }
        const declaration = typed.declarationCodeOf(tir);
        const inheritedMember = declaration !== null ? declaration.inheritedMember
          : tir.receiver === undefined ? undefined : typed.required.entriesByInstance.get(identity)?.inheritedMember;
        const inferredResultMayBeAbsent = analysis.referenceOutputs?.inferredResults.has(identity) === true;
        published.push({ kind: declaration === null ? "selected" : "declaration",
          instance, tir, mir, layoutValues, ...(inheritedMember === undefined ? {} : { inheritedMember }),
          ...(inferredResultMayBeAbsent ? { inferredResultMayBeAbsent: true } : {}) });
      }
      const placed = typed.placedSignatureByKey(identity);
      if (placed === null) return fail("Each published TIR body needs its actual placed signature answer.");
      const request = placed.request;
      if (request !== null) {
        const hold = chargeWork(account, 1 + request.definition.length) ?? admitArtifactIdentity(request.bindings, account) ?? chargeResultEntries(account, 2);
        if (hold !== null) return analysisStop(hold, unit);
        const common = { definition: request.definition, bindings: request.bindings, ordinal: request.ordinal, signature: placed.signature.id };
        let record: SignatureRecord;
        if (request.endpoint === "api-body") record = { ...common, kind: "api-body", body: tir.body };
        else if (request.endpoint === "advertised") record = { ...common, kind: "advertised" };
        else {
          const provider = providerOf(request.definition);
          if (provider.kind !== "complete") return analysisStop(provider, unit);
          record = { ...common, kind: "api-signature", provider: provider.value };
        }
        signatures.set(signatureRequestKey(request), record);
      }
    }
    modules.push({ module: module.module, tree: module.tree, bodies: published });
  }
  const declared = typed.required.declaredPlacements;
  if (declared !== null) {
    const placements = declared.entries();
    for (let position = 0; position < declared.size; position += 1) {
      const read = chargeWork(account, 1);
      if (read !== null) return analysisStop(read, unit);
      const row = placements.next();
      if (row.done) return fail("The retained declared signature inventory is dense.");
      const [key, { request, signature, body }] = row.value;
      if (body === null ? request.endpoint !== "api-signature" : request.endpoint !== "api-body")
        return fail("A declared execution retains its actual API signature or authored virtual slot.");
      const previous = signatures.get(key);
      if (previous !== undefined) {
        if (previous.signature !== signature.id || body !== null && (previous.kind !== "api-body" || previous.body !== body))
          return fail("One selected declared signature request retains one actual answer.");
        continue;
      }
      const keep = chargeResultEntries(account, 2);
      if (keep !== null) return analysisStop(keep, unit);
      if (body !== null) {
        signatures.set(key, { definition: request.definition, bindings: request.bindings, ordinal: request.ordinal,
          signature: signature.id, kind: "api-body", body });
        continue;
      }
      const provider = providerOf(request.definition);
      if (provider.kind !== "complete") return analysisStop(provider, unit);
      signatures.set(key, { definition: request.definition, bindings: request.bindings, ordinal: request.ordinal,
        signature: signature.id, kind: "api-signature", provider: provider.value });
    }
  }
  const orderText = (left: string, right: string) =>
    chargeWork(account, left.length + right.length) ?? compareText(left, right);
  const chapters = orderRows(modules, (left, right) => orderText(left.module, right.module), account);
  if (chapters.kind !== "complete") return analysisStop(chapters, unit);
  const sourcePackages = inputs.snapshot.source.input.packages;
  const packages: ProgramIndex["packages"][number][] = [];
  for (let index = 0; index < sourcePackages.packages.length; index += 1) {
    const read = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
    if (read !== null) return analysisStop(read, unit);
    const record = sourcePackages.packages[index];
    if (record === undefined) return fail("An admitted package vector is dense.");
    const dependencies: PackageId[] = [];
    for (let slot = 0; slot < record.dependencies.length; slot += 1) {
      const read = chargeWork(account, 1);
      if (read !== null) return analysisStop(read, unit);
      const edge = record.dependencies[slot];
      if (edge === undefined) return fail("An admitted dependency vector is dense.");
      if (edge.resolved === null) continue;
      const keep = chargeResultEntries(account, 1);
      if (keep !== null) return analysisStop(keep, unit);
      dependencies.push(edge.resolved);
    }
    const sorted = orderRows(dependencies, orderText, account);
    if (sorted.kind !== "complete") return analysisStop(sorted, unit);
    packages.push({ id: record.id, name: record.name, packageRoot: record.packageRoot,
      sourceRoot: record.sourceRoot, dependencies: sorted.value, exports: record.exports });
  }
  const records: ProgramIndex["modules"][number][] = [];
  for (let index = 0; index < source.modules.length; index += 1) {
    const read = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
    if (read !== null) return analysisStop(read, unit);
    const module = source.modules[index]?.module;
    if (module === undefined) return fail("A checked module vector is dense.");
    const identify = chargeWork(account, module.module.length);
    if (identify !== null) return analysisStop(identify, unit);
    const decoded = decodeModuleId(module.module);
    if (decoded.kind !== "decoded") return fail("A checked module retains its actual qualified package identity.");
    records.push({ module: module.module, package: decoded.value.package,
      root: { definition: module.tree.tsonic.definition, node: module.tree.id }, items: module.items,
      exports: module.exports, bindings: module.bindings });
  }
  const signatureRows = chargeWork(account, signatures.size) ?? chargeResultEntries(account, signatures.size + 1);
  if (signatureRows !== null) return analysisStop(signatureRows, unit);
  const nominals = source.nativeNominals;
  if (nominals !== null) {
    const retain = chargeWork(account, nominals.size) ?? chargeResultEntries(account, nominals.size + 1);
    if (retain !== null) return analysisStop(retain, unit);
  }
  const index: ProgramIndex = {
    rootPackage: sourcePackages.rootPackage, packages, modules: records, types: viewTypes(source.types), signatures: [...signatures.values()],
    nativeNominals: nominals === null ? [] : [...nominals.values()],
    ...(analysis.referenceOutputs === null ? {} : { nativeStaticOutputs: analysis.referenceOutputs.statics }),
    metadata: analysis.metadata, constants: analysis.constants,
    initialization: analysis.initialization,
  };
  return { kind: "ok", diagnostics: typed.database.diagnostics(), value: { index, modules: chapters.value } };
}
