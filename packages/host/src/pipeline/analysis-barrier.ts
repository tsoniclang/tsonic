import type { CallerRefusal, DataflowAccount, DataflowResult, DataflowStop } from "../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork } from "../dataflow/index.js";
import type { Diagnostic, Result, UnitAnswerPosition, UnitDiagnostic, UnitRequest } from "../diag/contract.js";
import { orderDiagnostics, resourceLimitDiagnostic, throwInvariant } from "../diag/index.js";
import type { BodyId, DefId, SigId, TyId } from "../ids/contract.js";
import { checkedDeclaringClassOf, checkedClassFieldPlacementOf, checkedClassMemberTemplateOf, checkedLocalFreeClosureTemplateOf, checkedFieldKeyOf, checkedInterfaceFormalOf, checkedNominalReferenceHoldingOf, checkedSourceObjectFieldsOf, checkedSourceObjectHoldingOf, checkedSourceResultHoldingOf, isCallableFamilyPair, selectedEndpointRoleFaults } from "../ir-hir/index.js";
import type { CheckedNominalReferenceRead, CheckedSourceObjectRead, HirCallableEndpoint, HirNode } from "../ir-hir/contract.js";
import type { ParameterSlot, Summary,
  MetadataRecord, ObservationFact, SummaryAnswer, SummaryKey } from "../ir-facts/contract.js";
import { admitArtifactIdentity, admitSummaryIdentity, summaryKey } from "../ir-facts/index.js";
import type { MirBody } from "../ir-mir/contract.js";
import type { TirBody } from "../ir-tir/contract.js";
import type { BodyInstance, Execution, TypeTerm } from "../ir-types/contract.js";
import { executionKey, instanceKey, internType, nativeCarrierHoldingOf, readSignature, readType, sameNominalInstanceOwner, viewTypes } from "../ir-types/index.js";
import type { Query, QueryRefusal } from "../query/contract.js";
import type { ConvergenceMember, DeclaredSummaryInput } from "../summaries/contract.js";
import type { ConstantRecord, ProgramInitialization } from "../ir-program/contract.js";
import type { ErrorValue } from "../diag/contract.js";
import type { HostAnalysisInputs } from "./contract.js";
import type { DeclaredSignatureErrorData } from "../decls/contract.js";
import type { SourceSemanticInputs, SourceSemanticWitness } from "./semantic-queries.js";
import type { DiagnosedTypedSource, TypedSourceBarrier } from "./typed-barrier.js";
import type { InternalBodyInput } from "../lower-mir/contract.js";
import type { CheckedBodyNodeRange } from "./checked-inputs.js";
import { analysisStop } from "./analysis-stop.js";
import { checkedSourceViews } from "./checked-inputs.js";
import { produceStaticValues } from "./static-values.js";
import type { ObservationDemand } from "./layout-queries.js";
import { bindExternalStorage } from "./external-entries.js";
import { lowerMirDeps } from "./lower-mir-step.js";
import type { NativeReferenceOutputs } from "./reference-outputs.js";
import { referenceOutputsOf } from "./reference-outputs.js";
import { pipelineWiring } from "./wiring.js";

function fail(message: string): never {
  return throwInvariant({ owner: "pipeline", query: null, origin: null, message });
}

export interface AnalysisBarrier {
  readonly mir: ReadonlyMap<string, MirBody>;
  readonly observations: ReadonlyMap<string, readonly ObservationFact[]> | null;
  readonly constants: readonly ConstantRecord[];
  readonly metadata: readonly MetadataRecord[];
  readonly initialization: ProgramInitialization;
  readonly referenceOutputs: NativeReferenceOutputs | null;
}

export function analyzeTypedSource(inputs: HostAnalysisInputs, typed: DiagnosedTypedSource, account: DataflowAccount): QueryRefusal;
export function analyzeTypedSource(inputs: HostAnalysisInputs, typed: TypedSourceBarrier, account: DataflowAccount): Result<AnalysisBarrier>;
export function analyzeTypedSource(inputs: HostAnalysisInputs, typed: TypedSourceBarrier | DiagnosedTypedSource, account: DataflowAccount): Result<AnalysisBarrier> {
  const result = analyzeReadyBodies(inputs, typed, account);
  if (!("refusal" in typed)) return result;
  if (result.kind !== "refused") return fail("Diagnosed analysis cannot create a project initialization certificate.");
  const original = typed.refusal.diagnostics;
  const accumulated = [...new Set([...original, ...typed.database.diagnostics(), ...result.diagnostics])];
  if (accumulated.length === original.length) return typed.refusal;
  const [first, ...rest] = orderDiagnostics(accumulated);
  if (first === undefined) return fail("An analyzed diagnosed source retains an original failure.");
  return { kind: "refused", diagnostics: [first, ...rest] };
}

function analyzeReadyBodies(inputs: HostAnalysisInputs, typed: TypedSourceBarrier | DiagnosedTypedSource, account: DataflowAccount): Result<AnalysisBarrier> {
  const unit: UnitRequest = { query: "AnalyzeHostProgram", key: inputs.snapshot.source.input.packages.fingerprint };
  const setup = chargeResultEntries(account, 3);
  if (setup !== null) return analysisStop(setup, unit);
  const { source } = typed;
  const observationRanges = new Map<BodyId, CheckedBodyNodeRange[]>();
  const sources = checkedSourceViews(source.modules, (body, range) => {
    const existing = observationRanges.get(body);
    if (existing === undefined) observationRanges.set(body, [range]);
    else existing.push(range);
  });
  const itemOf = (definition: DefId) => {
    const reference = sources.declarationSourceOf(definition);
    return reference === null ? null : sources.nodeOf(reference);
  };
  const table = viewTypes(source.types);
  const mir = new Map<string, MirBody>();
  const observations = new Map<string, ObservationFact[]>();
  let observationDemands: ObservationDemand[] | null = null;
  let nativeOutputDemanded = false;
  const summaries = new Map<string, SummaryAnswer>();
  const { operations, operationIdentities, operationsByBody, dependencies, moduleExecutions, declared } = typed.required;
  const safety: Query<SourceSemanticInputs, BodyInstance, ErrorValue | null, SourceSemanticWitness, DeclaredSignatureErrorData> = {
    name: "safetyDiagnostics", keyData: instanceKey, answerPolicy: { kind: "refusal-only" },
    compute: (context, instance) => {
      const body = typed.bodies.get(instanceKey(instance));
      if (body === undefined) return fail("Safety requires its actual selected typed body.");
      return pipelineWiring.validate.safetyDiagnostics({ source: { bodyOf: typed.checkedBodyOf, nodeOf: typed.sourceNodeOf } }, body,
        { query: context.fact.query, key: context.fact.key });
    },
  };
  const readyBodyByKey = (identity: string) => typed.bodies.get(identity)
    ?? fail("The selected dependency needs its actual verified typed body instance.");
  const readyBody = (instance: BodyInstance) => readyBodyByKey(instanceKey(instance));
  const lower = (body: TirBody, identity: string, requiredEntries: readonly number[]): Result<MirBody> => {
    const run = { interner: source.types,
      defs: { completionSelector: internType(source.types, { kind: "primitive", primitive: "int32" }),
        exceptionStorage: internType(source.types, { kind: "intrinsic", intrinsic: "unknown" }) },
      lowering: inputs.limits.lowering,
      ...(source.nativeFieldOf === null ? {} : { nativeFieldOf: source.nativeFieldOf }),
      fieldInitializerOf: (instance: BodyInstance): Result<TirBody> => {
        const work = chargeWork(account, 1 + instance.body.length) ?? admitArtifactIdentity(instance.bindings, account)
          ?? chargeResultEntries(account, 1);
        if (work !== null) return analysisStop(work, unit);
        return { kind: "ok", value: readyBody(instance), diagnostics: [] };
      } };
    const internal: InternalBodyInput[] = [];
    const included = new Set<BodyId>();
    const originalRoot = body.root.kind === "SourceFile" ? sources.bodies.get(body.body)?.root : undefined;
    const include = (child: BodyId): DataflowStop | null => {
      const work = chargeWork(account, 1);
      if (work !== null) return work;
      if (included.has(child)) return null;
      if (originalRoot?.kind === "SourceFile") {
        const checked = sources.bodies.get(child);
        const member = checked === undefined ? null : itemOf(checked.owner);
        if (checked !== undefined && member !== null) {
          let stopped: DataflowStop | null = null;
          const template = checkedClassMemberTemplateOf(originalRoot, member, checked, itemOf,
            work => (stopped = chargeWork(account, work)) === null);
          if (stopped !== null || template === true) return stopped;
        }
      } else if (inputs.snapshot.nativeFacts.nativeCallableCreation !== null) {
        const before = chargeWork(account, 1 + child.length);
        if (before !== null) return before;
        const nested = sources.bodies.get(child);
        if (nested !== undefined) {
          const admitted = chargeWork(account, 1 + nested.owner.length);
          if (admitted !== null) return admitted;
          const original = itemOf(nested.owner);
          const scope = source.descriptions.get(nested.owner)?.generics;
          if (original !== null && scope !== undefined && checkedLocalFreeClosureTemplateOf(original, nested, scope)) return null;
        }
      }
      const instance: BodyInstance = { body: child, bindings: body.bindings };
      const selected = typed.bodies.get(instanceKey(instance));
      if (selected === undefined) {
        const nested = sources.bodies.get(child);
        const reference = nested === undefined ? null : sources.declarationSourceOf(nested.owner);
        const original = reference === null ? null : sources.nodeOf(reference);
        if (body.root.kind === "SourceFile" && original?.kind === "FunctionDeclaration" && original.tsonic.body === child && original.body === nested?.root
          || original?.kind === "Parameter" && original.tsonic.initializer === child && original.initializer === nested?.root
          || original?.kind === "BindingElement" && original.initializer === nested?.root) return null;
      }
      if (selected === undefined) return fail("A required lowered initializer needs its actual verified typed body.");
      const growth = chargeResultEntries(account, 3);
      if (growth !== null) return growth;
      included.add(child);
      internal.push({ instance, signature: selected.signature, captures: selected.captures, asynchronous: selected.asynchronous,
        ...(selected.receiver === undefined ? {} : { receiver: selected.receiver }) });
      return null;
    };
    for (const child of body.nestedBodies) {
      const stop = include(child);
      if (stop !== null) return analysisStop(stop, unit);
    }
    for (const header of body.params) {
      const stop = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
      if (stop !== null) return analysisStop(stop, unit);
      if (header.initializer.kind === "ready-default" && header.tsonic.initializer !== null) {
        const stop = include(header.tsonic.initializer);
        if (stop !== null) return analysisStop(stop, unit);
      }
    }
    return pipelineWiring.lowerMir.lowerToMir(lowerMirDeps(run,
      { request: { query: "mirBody", key: identity }, position: { kind: "result" } }), body, internal, requiredEntries);
  };
  const lowerAdmittedRuntime = (identity: string): Result<MirBody> => {
    const previous = mir.get(identity);
    if (previous !== undefined) return { kind: "ok", diagnostics: [], value: previous };
    const entries = typed.required.entriesByInstance.get(identity)?.provided;
    if (entries === undefined)
      return fail("A runtime MIR demand needs the actual independently required execution entries.");
    const body = readyBodyByKey(identity);
    const lowered = lower(body, identity, typed.declarationCodeOf(body)?.provided ?? entries);
    if (lowered.kind === "refused") return lowered;
    const growth = chargeResultEntries(account, 1);
    if (growth !== null) return analysisStop(growth, unit);
    mir.set(identity, lowered.value);
    return lowered;
  };
  for (const body of typed.bodies.values()) {
    if (body.bindings.kind !== "instantiated" || typed.layoutOnly(body)) continue;
    const instance: BodyInstance = { body: body.body, bindings: body.bindings };
    const identity = instanceKey(instance);
    const safe = typed.database.run(safety, instance);
    if (safe.kind === "refused") return safe;
    if (safe.value !== null) {
      const first = safe.diagnostics[0];
      if (first === undefined) return fail("A safety error requires its actual original diagnostic.");
      return { kind: "refused", diagnostics: [first, ...safe.diagnostics.slice(1)] };
    }
    if (typed.constantEntriesOf(body) !== null) continue;
    const declaration = typed.declarationCodeOf(body);
    if (declaration !== null && !typed.required.entriesByInstance.has(identity)) {
      const lowered = lower(body, identity, declaration.provided);
      if (lowered.kind === "refused") return lowered;
      const retain = chargeResultEntries(account, 1);
      if (retain !== null) return analysisStop(retain, unit);
      mir.set(identity, lowered.value);
      continue;
    }
    const growth = chargeResultEntries(account, 2);
    if (growth !== null) return analysisStop(growth, unit);
    if (sources.bodies.get(body.body)?.owner !== body.owner)
      return fail("A selected execution requires its actual checked body and declaration.");
    for (const range of observationRanges.get(body.body) ?? []) for (let position = range.start; position < range.end; position += 1) {
      const node = range.nodes[position];
      if (node === undefined) return fail("The actual checked body node inventory is dense.");
      const metadata = node.tsonic;
      const value = metadata !== null && "value" in metadata ? metadata.value : metadata;
      if (value === null || !("observation" in value)) continue;
      const observation = value.observation;
      if (observation.kind === "unavailable") return fail("A selected execution cannot borrow unavailable observation capture.");
      if (observation.value !== null) {
        const stop = chargeWork(account, 1) ?? chargeResultEntries(account, observationDemands === null ? 4 : 3);
        if (stop !== null) return analysisStop(stop, unit);
        (observationDemands ??= []).push({ instance, at: observation.value.occurrence });
      }
    }
    observations.set(identity, []);
  }
  const staticValues = produceStaticValues(inputs, typed, table, {
    runtime: identity => {
      const read = chargeWork(account, 1);
      if (read !== null) return analysisStop(read, unit);
      if (!observations.has(identity))
        return fail("Constant evaluation demands only an independently required, Safety-checked runtime body.");
      return lowerAdmittedRuntime(identity);
    },
    enumeration: identity => {
      const body = readyBodyByKey(identity);
      const entries = typed.constantEntriesOf(body);
      if (entries === null) return fail("Enum evaluation requires its actual verified initializer entries.");
      return lower(body, identity, entries);
    },
    layout: identity => {
      const body = readyBodyByKey(identity);
      const signature = readSignature(source.types, body.signature);
      if (body.params.length !== 0 || body.captures.length !== 0 || signature.parameters.length !== 0)
        return fail("A Layout operand requires the actual argumentless capture-free prepared execution.");
      return lower(body, identity, [0]);
    },
    named: (body, identity) => lower(body, identity, [0]),
  }, observationDemands, account, unit);
  if (staticValues.kind === "refused") return staticValues;
  for (const identity of observations.keys()) {
    const lowered = lowerAdmittedRuntime(identity);
    if (lowered.kind === "refused") return lowered;
  }
  for (const row of staticValues.value.rows) {
    const paid = chargeWork(account, 1 + row.instance.body.length) ?? admitArtifactIdentity(row.instance.bindings, account)
      ?? chargeResultEntries(account, 1);
    if (paid !== null) return analysisStop(paid, unit);
    const actual = observations.get(instanceKey(row.instance));
    if (actual === undefined) return fail("A completed observation belongs to its actual selected MIR body.");
    actual.push(row.observation);
  }
  const conditionRefusal: CallerRefusal = { kind: "refused", diagnostics: [resourceLimitDiagnostic({ owner: "pipeline",
    limit: "condition alternatives", maximum: inputs.limits.analyses.maximumConditionAlternatives,
    site: { kind: "none" }, unit: { request: unit, position: { kind: "result" } } })] };
  const iterationRefusal: CallerRefusal = { kind: "refused", diagnostics: [resourceLimitDiagnostic({ owner: "pipeline",
    limit: "component iterations", maximum: inputs.limits.summaries.maximumIterationsPerComponent,
    site: { kind: "none" }, unit: { request: unit, position: { kind: "result" } } })] };
  const components = pipelineWiring.summaries.componentsOf({ account, maximumComponentSize: inputs.limits.summaries.maximumComponentSize,
    componentRefusal: { kind: "refused", diagnostics: [resourceLimitDiagnostic({ owner: "pipeline", limit: "component members",
      maximum: inputs.limits.summaries.maximumComponentSize, site: { kind: "none" }, unit: { request: unit, position: { kind: "result" } } })] } },
  { operations, dependencies });
  if (components.kind !== "complete") return analysisStop(components, unit);
  const componentSetup = chargeResultEntries(account, 3);
  if (componentSetup !== null) return analysisStop(componentSetup, unit);
  const componentOf = new Map<string, number>();
  const componentIndices = new Map<string, number>();
  const componentKeys = [];
  for (let index = 0; index < components.value.components.length; index += 1) {
    const row = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
    if (row !== null) return analysisStop(row, unit);
    const component = components.value.components[index];
    if (component === undefined) return fail("The canonical component inventory is dense.");
    let first: string | null = null;
    if (component.kind === "body") for (let position = 0; position < component.members.length; position += 1) {
      const read = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
      if (read !== null) return analysisStop(read, unit);
      const member = component.members[position];
      const operation = member === undefined ? undefined : operations[member];
      if (operation?.kind !== "body") return fail("The canonical body component inventory is dense.");
      const identity = member === undefined ? undefined : operationIdentities[member];
      if (identity === undefined) return fail("A component member borrows the actual admitted operation identity.");
      componentOf.set(identity, index);
      if (first === null) {
        const key = admitSummaryIdentity(operation, account) ?? chargeResultEntries(account, 1);
        if (key !== null) return analysisStop(key, unit);
        first = executionKey(operation.execution);
        componentIndices.set(first, index);
      }
    }
    componentKeys.push(first);
  }
  interface StableBodyAnswer {
    readonly summaryKey: string;
    readonly answer: SummaryAnswer;
  }
  const bodySummaryOf: Query<SourceSemanticInputs, string, readonly StableBodyAnswer[], SourceSemanticWitness, DeclaredSignatureErrorData> = {
    name: "bodySummaryOf", keyData: key => key, answerPolicy: { kind: "refusal-only" },
    compute: (context, key) => {
      const index = componentIndices.get(key);
      const component = index === undefined ? undefined : components.value.components[index];
      if (component === undefined || component.kind !== "body" || index === undefined)
        return fail("A convergence request needs its actual closed body component.");
      const outsideGrowth = chargeResultEntries(account, 4);
      if (outsideGrowth !== null) return analysisStop(outsideGrowth, unit);
      const outside: { readonly key: SummaryKey; readonly answer: SummaryAnswer }[] = [];
      const outsideKeys = new Set<string>();
      for (let position = 0; position < component.rows.length; position += 1) {
        const read = chargeWork(account, 1);
        if (read !== null) return analysisStop(read, unit);
        const row = component.rows[position];
        const dependency = row === undefined ? undefined : dependencies[row];
        if (dependency === undefined) return fail("A component dependency row must retain its actual closed inventory index.");
        const admission = admitSummaryIdentity(dependency.target, account);
        if (admission !== null) return analysisStop(admission, unit);
        const key = summaryKey(dependency.target);
        if (componentOf.get(key) === index) continue;
        if (outsideKeys.has(key)) continue;
        const answer = summaries.get(key);
        if (answer === undefined) return fail("The selected component requires its already completed exact outside answer.");
        const growth = chargeResultEntries(account, 3);
        if (growth !== null) return analysisStop(growth, unit);
        outsideKeys.add(key);
        outside.push({ key: dependency.target, answer });
      }
      const requested: UnitRequest = { query: context.fact.query, key: context.fact.key };
      const members: ConvergenceMember[] = [];
      for (let position = 0; position < component.members.length; position += 1) {
        const read = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
        if (read !== null) return analysisStop(read, unit);
        const member = component.members[position];
        const selected = member === undefined ? undefined : operations[member];
        if (selected?.kind !== "body") return fail("A body component requires its exact selected executions.");
        const paid = admitSummaryIdentity(selected, account);
        if (paid !== null) return analysisStop(paid, unit);
        const graph = mir.get(instanceKey(selected.execution.instance));
        if (graph === undefined) return fail("A body round requires its actual verified graph.");
        members.push({ execution: selected.execution, mir: graph, tir: readyBody(selected.execution.instance), unit: requested });
      }
      const nominalRead = (meter: DataflowAccount): CheckedNominalReferenceRead => ({
        itemOf: definition => {
          if (chargeWork(meter, 12 + definition.length) !== null) return null;
          const reference = sources.declarationSourceOf(definition);
          return reference === null ? null : sources.nodeOf(reference);
        },
        typeOf: value => readType(source.types, value),
        admit: (work, records) => (chargeWork(meter, work) ?? chargeResultEntries(meter, records)) === null,
      });
      const result = pipelineWiring.summaries.convergeComponent({
        analyzeStorageUse: pipelineWiring.liveness.analyzeStorageUse, analyzeBodyRound: pipelineWiring.bodyAnalysis.analyzeBodyRound,
        environment: { types: table, nativeFacts: inputs.snapshot.nativeFacts, bindingScopeOf: definition => source.descriptions.get(definition)?.generics ?? null,
          typeOf: type => readType(source.types, type), mirBody: instance => mir.get(instanceKey(instance)) ?? null,
          signatureOf: signature => readSignature(source.types, signature),
          staticModuleBindingsOf: typed.staticModuleBindingsOf,
          staticTypeOf: reference => reference.kind === "item" ? typed.staticStorageOf(reference.value) : null,
          sourceOriginOf: (meter, reference) => {
            const owner = reference.kind === "body" ? reference.value.body : reference.value.owner;
            const paid = chargeWork(meter, 1 + owner.length);
            return paid ?? { kind: "complete", value: sources.nodeOf(reference)?.origin ?? null };
          },
          initializerFieldKeyOf: (meter, field) => {
            const paid = chargeWork(meter, 1 + field.owner.length);
            if (paid !== null) return paid;
            const actual = sources.nodeOf({ kind: "item", value: field });
            if (actual?.kind !== "PropertyDeclaration" || actual.tsonic.declaration.kind !== "definition"
              || actual.tsonic.declaration.definition !== field.owner || actual.tsonic.initializer === null
              || checkedClassFieldPlacementOf(actual, () => chargeWork(meter, 1) === null) !== "instance")
              return accountFailure(meter) ?? fail("A placed initializer requires its actual qualified instance field.");
            const key = checkedFieldKeyOf(actual, (work, records) =>
              (chargeWork(meter, work) ?? chargeResultEntries(meter, records)) === null);
            return accountFailure(meter) ?? { kind: "complete", value: key };
          },
          authoredInstanceField: (meter, definition, allocation) => {
            const admit = chargeWork(meter, 1 + definition.length);
            if (admit !== null) return admit;
            const reference = sources.declarationSourceOf(definition);
            const actual = reference?.kind === "item" && reference.value.owner === definition ? sources.nodeOf(reference) : null;
            const placement = actual?.kind === "PropertyDeclaration" && actual.tsonic.declaration.kind === "definition"
              && actual.tsonic.declaration.definition === definition
              ? checkedClassFieldPlacementOf(actual, () => chargeWork(meter, 1) === null) : null;
            if (placement !== "instance" || actual?.kind !== "PropertyDeclaration")
              return accountFailure(meter) ?? { kind: "complete", value: null };
            if (allocation === null) return { kind: "complete", value: "instance" };
            if (allocation.kind !== "body") return { kind: "complete", value: null };
            const lookup = chargeWork(meter, 4 + allocation.value.body.length);
            if (lookup !== null) return lookup;
            const node = sources.nodeOf(allocation);
            const application = node?.kind === "NewExpression" ? node.tsonic.application : null;
            const target = application?.kind === "available" && application.value.kind === "construct"
              ? application.value.selection?.targetClass : null;
            const parent = actual.tsonic.parent;
            if (target == null || parent === null) return { kind: "complete", value: null };
            const read = nominalRead(meter);
            const owner = read.itemOf(target.owner);
            if (owner?.kind !== "ClassDeclaration" || owner.tsonic.definition !== target.owner || owner.id !== target.node)
              return accountFailure(meter) ?? { kind: "complete", value: null };
            const declaration = checkedDeclaringClassOf(owner, parent, read);
            return accountFailure(meter) ?? { kind: "complete", value: declaration === null || declaration === "outside" ? declaration : "instance" };
          },
          carrierHoldingOf: (meter, carrier) => {
            const setup = chargeWork(meter, 1);
            if (setup !== null) return setup;
            const rows = inputs.snapshot.nativeFacts.carrierHolding;
            const read = chargeWork(meter, rows.length);
            return read ?? { kind: "complete", value: nativeCarrierHoldingOf(rows, carrier) };
          },
          nativeNominalHoldingOf: source.nativeNominals === null ? null : (meter, definition) => {
            const read = chargeWork(meter, 2 + definition.length);
            return read ?? { kind: "complete", value: source.nativeNominals?.get(definition)?.holding ?? null };
          },
          enumValueOf: staticValues.value.enumValueOf,
          observationOf: (meter, instance, at) => {
            const paid = chargeWork(meter, 1 + instance.body.length) ?? admitArtifactIdentity(instance.bindings, meter);
            if (paid !== null) return paid;
            const selected = observations.get(instanceKey(instance));
            if (selected === undefined || at.body !== instance.body) return { kind: "complete", value: null };
            for (let index = 0; index < selected.length; index += 1) {
              const read = chargeWork(meter, 1);
              if (read !== null) return read;
              const row = selected[index];
              if (row === undefined) return fail("A completed observation inventory is dense.");
              if (row.node === at.node) return { kind: "complete", value: row };
            }
            return { kind: "complete", value: null };
          },
          sourceObjectHolding: (account, instance, local, storage) => {
            const admitted = chargeWork(account, 1 + local.body.length);
            if (admitted !== null) return admitted;
            const body = sources.bodies.get(local.body);
            if (body === undefined) return fail("An executable source local belongs to its actual checked body.");
            const localRead = chargeWork(account, 5);
            if (localRead !== null) return localRead;
            const read: CheckedSourceObjectRead = {
              bodyOf: id => sources.bodies.get(id) ?? null,
              bindingOf: source.bindingOf,
              typeOf: type => readType(source.types, type),
              nodeOf: reference => {
                const owner = reference.kind === "item" ? reference.value.owner : reference.value.body;
                return chargeWork(account, 18 + owner.length) === null ? sources.nodeOf(reference) : null;
              }, itemOf: definition => {
                if (chargeWork(account, 12 + definition.length) !== null) return null;
                const reference = sources.declarationSourceOf(definition);
                return reference === null ? null : sources.nodeOf(reference);
              }, admit: (work, records) => (chargeWork(account, work) ?? chargeResultEntries(account, records)) === null,
            };
            const admitsAppliedStorage = (original: TypeTerm): boolean => {
              if (chargeWork(account, 2 + local.body.length) !== null
                || instance.body !== local.body || instance.bindings.kind !== "instantiated"
                || admitArtifactIdentity(instance.bindings, account) !== null) return false;
              const applied = typed.bodies.get(instanceKey(instance));
              if (chargeWork(account, 4) !== null) return false;
              const formal = applied?.locals[local.local];
              if (formal?.id !== local.local || formal.role !== "parameter" || formal.storage !== storage) return false;
              return sameNominalInstanceOwner(original, readType(source.types, storage),
                cost => chargeWork(account, cost)) === true;
            };
            if (inputs.snapshot.nativeFacts.nominalReferenceView === "preserve-reference"
              && checkedInterfaceFormalOf(body, local, storage, read, admitsAppliedStorage))
              return { kind: "complete", value: "reference" };
            const interfaceStop = accountFailure(account);
            if (interfaceStop !== null) return interfaceStop;
            const holding = checkedSourceObjectHoldingOf(body, local, storage, read);
            const stopped = accountFailure(account);
            if (stopped !== null) return stopped;
            if (holding !== null || inputs.snapshot.nativeFacts.nominalReferenceView !== "preserve-reference")
              return { kind: "complete", value: holding };
            const binding = chargeWork(account, 1);
            if (binding !== null) return binding;
            const slot = body.locals[local.local];
            const nominal = slot?.id === local.local && slot.role === "binding" && slot.checkerSlot.kind === "available"
              && slot.checkerSlot.value === storage ? checkedNominalReferenceHoldingOf(storage, read) : null;
            return accountFailure(account) ?? { kind: "complete", value: nominal };
          },
          sourceNominalHoldingOf: (meter, type) => {
            const setup = chargeWork(meter, 1);
            if (setup !== null) return setup;
            if (inputs.snapshot.nativeFacts.nominalReferenceView !== "preserve-reference")
              return { kind: "complete", value: null };
            const holding = checkedNominalReferenceHoldingOf(type, nominalRead(meter));
            return accountFailure(meter) ?? { kind: "complete", value: holding };
          },
          sourceCallResultOf: (meter, callee) => {
            const setup = chargeWork(meter, 1);
            if (setup !== null) return setup;
            const itemOf = (definition: DefId) => {
              if (chargeWork(meter, 12 + definition.length) !== null) return null;
              const reference = sources.declarationSourceOf(definition);
              return reference === null ? null : sources.nodeOf(reference);
            };
            const resultHolding = (declaration: HirNode | null, api: HirCallableEndpoint, result: TyId): DataflowResult<"reference" | "reference-optional" | null> => {
              const holding = declaration === null ? null : checkedSourceResultHoldingOf(declaration, api, result, {
                bodyOf: id => sources.bodies.get(id) ?? null, nodeOf: sources.nodeOf, itemOf, bindingOf: source.bindingOf,
                typeOf: type => readType(source.types, type),
                admit: (work, records) => (chargeWork(meter, work) ?? chargeResultEntries(meter, records)) === null,
              });
              return accountFailure(meter) ?? { kind: "complete", value: holding };
            };
            if ("dispatched" in callee) {
              const fields = chargeWork(meter, 5);
              if (fields !== null) return fields;
              const { target, signature } = callee.dispatched;
              const identity = admitSummaryIdentity(target, meter);
              if (identity !== null) return identity;
              const placed = target.kind === "body" ? typed.placedSignatureByKey(instanceKey(target.execution.instance)) : declared?.get(summaryKey(target))?.placement;
              if (placed?.request == null || placed.signature.id !== signature || placed.signature.result !== callee.result)
                return { kind: "complete", value: null };
              const request = placed.request;
              const owner = itemOf(request.definition);
              const refused = accountFailure(meter);
              if (refused !== null) return refused;
              if (owner?.kind === "PropertySignature" || owner?.kind === "PropertyDeclaration") {
                if (target.kind !== "declared" || request.endpoint !== "api-signature" || request.ordinal !== 0
                  || target.execution.provided !== 0 || placed.signature.parameters.length !== 0) return { kind: "complete", value: null };
                const lookup = chargeWork(meter, 4 + request.definition.length);
                if (lookup !== null) return lookup;
                const property = source.nativeProperties?.ready(request.definition);
                if (property == null || property.node !== owner) return { kind: "complete", value: null };
                const endpoint = property.getter;
                return endpoint === null ? { kind: "complete", value: null } : resultHolding(owner, endpoint, callee.result);
              }
              if (owner?.kind !== "MethodDeclaration" && owner?.kind !== "MethodSignature" && owner?.kind !== "GetAccessor")
                return { kind: "complete", value: null };
              const start = chargeWork(meter, 3);
              if (start !== null) return start;
              const endpoints = owner.tsonic.signatures;
              let ordinal = 0;
              for (let index = 0; index < endpoints.length; index++) {
                const paid = chargeWork(meter, 4);
                if (paid !== null) return paid;
                const endpoint = endpoints[index];
                if (endpoint === undefined || endpoint.role !== request.endpoint) continue;
                if (ordinal++ !== request.ordinal) continue;
                if (endpoint.declaration !== request.definition || endpoint.body !== (target.kind === "body" ? target.execution.instance.body : null))
                  return { kind: "complete", value: null };
                return resultHolding(owner, endpoint, callee.result);
              }
              return { kind: "complete", value: null };
            }
            const { activation, decision } = callee;
            const { api, advertised, completion, result } = decision;
            if (activation === null || api.role !== "api-body" || api.body !== activation.body)
              return { kind: "complete", value: null };
            const mode = decision.activation;
            if (mode === null && (selectedEndpointRoleFaults(false, advertised, api) !== 0
              || completion.completion !== result || completion.yielded !== null || completion.sent !== null))
              return { kind: "complete", value: null };
            const admission = chargeWork(meter, 2 + activation.body.length + api.declaration.length)
              ?? admitArtifactIdentity(activation.bindings, meter);
            if (admission !== null) return admission;
            if (mode !== null) {
              const fields = chargeWork(meter, 9);
              if (fields !== null) return fields;
              const split = advertised.declaration !== api.declaration;
              if (selectedEndpointRoleFaults(split, advertised, api) !== 0) return { kind: "complete", value: null };
              if (split) {
                const family = chargeWork(meter, 2 + advertised.declaration.length + api.declaration.length);
                if (family !== null) return family;
                if (!isCallableFamilyPair(advertised, source.callableFamilyOf(advertised.declaration),
                  api, source.callableFamilyOf(api.declaration))) return { kind: "complete", value: null };
              }
              const body = typed.bodies.get(instanceKey(activation));
              if (body === undefined || body.owner !== api.declaration) return { kind: "complete", value: null };
              const { asynchronous, generator } = body;
              if (!asynchronous && !generator || body.signature !== completion.signature
                || body.completion !== completion.completion || body.yielded !== completion.yielded || body.sent !== completion.sent)
                return { kind: "complete", value: null };
              const family = generator ? asynchronous ? "async-generator" : "generator" : "async";
              if (mode !== inputs.snapshot.nativeFacts.handleActivation[family]) return { kind: "complete", value: null };
              return { kind: "complete", value: readSignature(source.types, body.signature).result === result ? "handle" : null };
            }
            const placed = typed.placedSignatureByKey(instanceKey(activation));
            if (placed?.request?.definition !== api.declaration || placed.request.endpoint !== api.role || placed.request.ordinal !== 0
              || placed.signature.id !== completion.signature || placed.signature.result !== result)
              return { kind: "complete", value: null };
            return resultHolding(itemOf(api.declaration), api, result);
          },
          sourceObjectFields: (meter, identity) => {
            const admitted = chargeWork(meter, 1 + identity.length) ?? chargeResultEntries(meter, 4);
            if (admitted !== null) return admitted;
            const body = sources.bodies.get(identity);
            if (body === undefined) return fail("An executable field belongs to its actual checked body.");
            const nodeOf = (reference: Parameters<typeof sources.nodeOf>[0]) => {
              const owner = reference.kind === "item" ? reference.value.owner : reference.value.body;
              return chargeWork(meter, 18 + owner.length) === null ? sources.nodeOf(reference) : null;
            };
            const fields = checkedSourceObjectFieldsOf(body, {
              bodyOf: id => sources.bodies.get(id) ?? null, nodeOf, bindingOf: source.bindingOf,
              itemOf: definition => {
                if (chargeWork(meter, 12 + definition.length) !== null) return null;
                const reference = sources.declarationSourceOf(definition);
                return reference === null ? null : nodeOf(reference);
              }, typeOf: type => readType(source.types, type),
              admit: (work, records) => (chargeWork(meter, work) ?? chargeResultEntries(meter, records)) === null,
            });
            return { kind: "complete", value: node => {
              const paid = chargeWork(meter, 1);
              if (paid !== null) return paid;
              const access = nodeOf({ kind: "body", value: { body: identity, node } });
              const field = access?.kind === "PropertyAccessExpression" ? fields.field(access) : null;
              return accountFailure(meter) ?? { kind: "complete", value: field };
            } };
          },
          limits: inputs.limits.analyses },
        account, dispatchAt: typed.required.dispatchAt,
        entryPlacementAt: typed.required.entryPlacementAt,
      }, { inventory: components.value, component: index, members,
        outside, maximumIterations: inputs.limits.summaries.maximumIterationsPerComponent, iterationRefusal });
      if (result.kind !== "complete") return analysisStop(result, unit);
      const setup = chargeResultEntries(account, 5);
      if (setup !== null) return analysisStop(setup, unit);
      const positions: UnitAnswerPosition[] = [];
      const endings: UnitAnswerPosition[] = [];
      const diagnostics: Diagnostic[] = [];
      const emissions: UnitDiagnostic[] = [];
      const published: StableBodyAnswer[] = [];
      for (let position = 0; position < result.value.length; position += 1) {
        const read = chargeWork(account, 1) ?? chargeResultEntries(account, 7);
        if (read !== null) return analysisStop(read, unit);
        const row = result.value[position];
        if (row?.result.kind !== "ok") return fail("The actual component returns only final round results.");
        for (const items of [row.result.positions, row.result.diagnostics, row.result.emissions]) {
          const admitted = chargeWork(account, items.length) ?? chargeResultEntries(account, items.length);
          if (admitted !== null) return analysisStop(admitted, unit);
        }
        for (const entry of row.result.positions) if (entry.position.kind === "execution-source-node") positions.push(entry);
        for (const entry of row.result.diagnostics) diagnostics.push(entry);
        for (const entry of row.result.emissions) emissions.push(entry);
        const value = row.result.value;
        const answerPosition: UnitAnswerPosition = {
          position: { kind: "execution-result", execution: row.key }, error: "kind" in value ? value : null,
        };
        endings.push(answerPosition);
        published.push({ summaryKey: row.identity, answer: { value,
          unit: { request: requested, position: answerPosition.position } } });
      }
      for (const ending of endings) positions.push(ending);
      return { kind: "ok", value: published, diagnostics, emissions, positions };
    },
  };
  const declaredSummaryOf: Query<SourceSemanticInputs, string, Summary, SourceSemanticWitness, DeclaredSignatureErrorData> = {
    name: "declaredSummaryOf", keyData: key => key, answerPolicy: { kind: "refusal-only" },
    compute: (_context, key) => {
      const selectedRead = chargeWork(account, 1);
      if (selectedRead !== null) return analysisStop(selectedRead, unit);
      const selected = declared?.get(key);
      if (selected === undefined) return fail("A declared Summary requires its actual selected ready declaration.");
      const { execution, placement, scope, guarantee } = selected;
      const { signature } = placement;
      const setup = chargeResultEntries(account, 1);
      if (setup !== null) return analysisStop(setup, unit);
      const callables: { readonly slot: ParameterSlot; readonly signatures: readonly [SigId, ...SigId[]] }[] = [];
      const given = (type: TyId, parameter: number | null): DataflowStop | null => {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        const term = readType(source.types, type);
        if (term.kind !== "callable" && term.kind !== "shape") return null;
        if (term.calls.length === 0) return null;
        const retained = chargeWork(account, term.calls.length) ?? chargeResultEntries(account, 4 + term.calls.length);
        if (retained !== null) return retained;
        const first = term.calls[0];
        if (first === undefined) return fail("A callable retains its actual dense signature inventory.");
        const signatures: [SigId, ...SigId[]] = [first];
        for (let index = 1; index < term.calls.length; index += 1) {
          const signature = term.calls[index];
          if (signature === undefined) return fail("A callable retains its actual dense signature inventory.");
          signatures.push(signature);
        }
        callables.push({ slot: parameter === null ? { kind: "receiver" } : { kind: "parameter", index: parameter }, signatures });
        return null;
      };
      if (signature.receiver !== null) {
        const stop = given(signature.receiver, null);
        if (stop !== null) return analysisStop(stop, unit);
      }
      if (selected.kind === "setter") {
        const read = chargeWork(account, 1);
        if (read !== null) return analysisStop(read, unit);
        const formal = signature.parameters[0];
        if (formal === undefined) return fail("A selected declared setter retains its actual assigned-value formal.");
        const stop = given(formal.type, 0);
        if (stop !== null) return analysisStop(stop, unit);
      } else if (selected.kind !== "getter") for (let index = 0;
        index < (selected.kind === "iterator" ? signature.parameters.length : selected.parameters.length); index += 1) {
        const read = chargeWork(account, 1);
        if (read !== null) return analysisStop(read, unit);
        const mapping = selected.kind === "iterator" ? signature.parameters[index] : selected.parameters[index];
        if (mapping === undefined) return fail("A selected declared call retains ordered actual parameter mappings.");
        if (mapping.kind === "argument" && mapping.passing === "byref-writeonly-must-init") nativeOutputDemanded = true;
        if (mapping.kind !== "argument" && mapping.kind !== "returned-location" && mapping.kind !== "reference-argument"
          && mapping.kind !== "converted-argument" && mapping.kind !== "sum-argument" && mapping.kind !== "rest") continue;
        const formal = "type" in mapping ? mapping : signature.parameters[index];
        if (formal === undefined) return fail("A selected declared call requires its corresponding formal.");
        const stop = given(formal.type, index);
        if (stop !== null) return analysisStop(stop, unit);
      }
      const bindingRead = chargeWork(account, 4);
      if (bindingRead !== null) return analysisStop(bindingRead, unit);
      const dependent = guarantee === null
        ? scope.classParameters.length + scope.methodParameters.length + scope.capturedParameters.length + scope.selfOwners.length !== 0
        : guarantee.statement.bindingDependent;
      let binding: DeclaredSummaryInput;
      if (guarantee === null) binding = { kind: "unknown", execution, scope, bindingDependent: dependent, suspends: false };
      else {
        const admission = chargeWork(account, 4);
        if (admission !== null) return analysisStop(admission, unit);
        const { statement } = guarantee;
        const { identity } = statement;
        if (identity.memberId !== null || statement.writes.length !== 0 || statement.captures.length !== 0 || statement.callbacks.length !== 0)
          return fail("The selected native guarantee requires its actual member, declared cell and callback relations.");
        const output = chargeResultEntries(account, 28);
        if (output !== null) return analysisStop(output, unit);
        binding = { kind: "native", guarantee, execution, associations: [{ kind: "callable", identity, request: placement.request,
          signature, scope, member: null, guarantee: identity }], cells: { execution, origin: identity, cells: [], producers: [], captures: [] },
          relations: { callbacks: [], completionValues: [], concurrentWrites: [], contentsOnReturn: [], contentsOnUnwind: [],
            returns: true, unwinds: true, initialization: { cells: [], events: [], conditions: [{ alternatives: [] }, { alternatives: [[]] }],
              points: [{ kind: "return" }, { kind: "unwind" }], rows: [{ point: 0, cell: null, condition: 0 }, { point: 1, cell: null, condition: 0 }] } } };
      }
      const built = pipelineWiring.summaries.bindDeclaredSummary({ account, signature, transport: selected, source: selected.source, callables }, binding);
      if (built.kind !== "complete") return analysisStop(built, unit);
      if (built.value.kind === "refused") return built.value;
      const summary = built.value.value;
      const retained = chargeResultEntries(account, 11);
      if (retained !== null) return analysisStop(retained, unit);
      return { kind: "ok", value: summary, diagnostics: [], emissions: [], positions: [{ position: { kind: "result" }, error: null }] };
    },
  };
  const refusedAfterConvergence = (refusal?: Extract<Result<never>, { readonly kind: "refused" }>): Result<AnalysisBarrier> => {
    const diagnostics = typed.database.diagnostics();
    if (refusal !== undefined && diagnostics.length === refusal.diagnostics.length
      && diagnostics.every((diagnostic, index) => diagnostic === refusal.diagnostics[index])) return refusal;
    const [first, ...rest] = diagnostics;
    if (first === undefined) return fail("An unsuccessful convergence retains its actual diagnostic.");
    return { kind: "refused", diagnostics: [first, ...rest] };
  };
  let errorValued = false;
  for (let index = 0; index < components.value.components.length; index += 1) {
    const read = chargeWork(account, 1);
    if (read !== null) return analysisStop(read, unit);
    const component = components.value.components[index];
    if (component === undefined) return fail("The canonical component inventory is dense.");
    if (component.kind === "declared") {
      const operationRead = chargeWork(account, 1);
      if (operationRead !== null) return analysisStop(operationRead, unit);
      const selected = operations[component.operation];
      const key = operationIdentities[component.operation];
      if (selected?.kind !== "declared" || key === undefined) return fail("A declared component retains its actual admitted execution.");
      const result = typed.database.run(declaredSummaryOf, key);
      if (result.kind === "refused") return refusedAfterConvergence(result);
      summaries.set(key, { value: result.value, unit: { request: { query: declaredSummaryOf.name, key }, position: { kind: "result" } } });
      continue;
    }
    const key = componentKeys[index];
    if (key === null || key === undefined) return fail("A component requires its actual first complete execution key.");
    const result = typed.database.run(bodySummaryOf, key);
    if (result.kind === "refused") return refusedAfterConvergence(result);
    for (const row of result.value) {
      summaries.set(row.summaryKey, row.answer);
      if ("kind" in row.answer.value) errorValued = true;
    }
  }
  if (errorValued) return refusedAfterConvergence();
  if ("refusal" in typed) return typed.refusal;
  const diagnostics = typed.database.diagnostics();
  const entries: Execution[] = [];
  for (const [body, mode] of typed.exposure.bodies) {
    const read = chargeWork(account, 1);
    if (read !== null) return analysisStop(read, unit);
    if (mode === "parametric") {
      const template = typed.bodies.get(instanceKey({ body, bindings: { kind: "parametric" } }));
      if (template === undefined) return fail("An external generic entry requires its actual completed template.");
      continue;
    }
    const actual = operationsByBody.get(body);
    if (actual === undefined) return fail("An external executable entry requires its actual completed execution.");
    const growth = chargeWork(account, actual.length) ?? chargeResultEntries(account, actual.length);
    if (growth !== null) return analysisStop(growth, unit);
    for (const operation of actual) entries.push(operation.execution);
  }
  const plan: Execution[] = [];
  for (let index = 0; index < typed.initializationRoots.length; index += 1) {
    const stop = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
    if (stop !== null) return analysisStop(stop, unit);
    const root = typed.initializationRoots[index];
    const execution = root === undefined ? undefined : moduleExecutions.get(root.origin.module);
    if (execution === undefined || execution.instance.body !== root?.tsonic.body || execution.provided !== 0)
      return fail("A reachable source module requires its actual selected initializer execution.");
    plan.push(execution);
  }
  const summaryOf = (key: SummaryKey): SummaryAnswer => summaries.get(summaryKey(key))
    ?? fail("Initialization proof requires each actual completed stable summary.");
  const exposed = bindExternalStorage(typed.exposure.selections, plan, sources, summaryOf, account);
  if (exposed.kind !== "complete") return analysisStop(exposed, unit);
  const initialized = pipelineWiring.bodyAnalysis.proveInitialization({
    account, unit, conditionRefusal, maximumConditionAlternatives: inputs.limits.analyses.maximumConditionAlternatives,
    summaryOf,
    originOf: reference => sources.nodeOf(reference)?.origin ?? null,
    declarationOriginOf: definition => {
      const reference = sources.declarationSourceOf(definition);
      return reference === null ? null : sources.nodeOf(reference)?.origin ?? null;
    },
    originAt: position => {
      if (position.kind === "declared") return sources.nodeOf(position.source)?.origin ?? null;
      const block = mir.get(instanceKey(position.execution.instance))?.blocks[position.point.block];
      const operation = position.point.statement === null ? block?.terminator : block?.statements[position.point.statement];
      return operation?.origin ?? null;
    },
  }, { modules: plan, entries, storage: exposed.value.storage });
  if (initialized.kind !== "complete") return analysisStop(initialized, unit);
  if (initialized.value.kind === "refused") return initialized.value;
  if ("kind" in initialized.value.value) {
    const reported = initialized.value.diagnostics;
    const first = reported[0];
    if (first === undefined) return fail("The original initialization error requires its actual source diagnostics.");
    const growth = chargeWork(account, diagnostics.length + reported.length)
      ?? chargeResultEntries(account, diagnostics.length + reported.length + 1);
    return growth === null ? { kind: "refused", diagnostics: [first, ...reported.slice(1), ...diagnostics] } : analysisStop(growth, unit);
  }
  const planGrowth = chargeResultEntries(account, 1);
  if (planGrowth !== null) return analysisStop(planGrowth, unit);
  const initialization: ProgramInitialization = { entry: inputs.snapshot.entryPoint, external: exposed.value.external,
    modules: plan, entries };
  let referenceOutputs: NativeReferenceOutputs | null = null;
  if (nativeOutputDemanded) {
    const projected = referenceOutputsOf(account, mir, typed.bodies, summaries, itemOf);
    if (projected.kind !== "complete") return analysisStop(projected, unit);
    referenceOutputs = projected.value;
  }
  return { kind: "ok", diagnostics, value: { mir,
    observations: staticValues.value.rows.length === 0 ? null : observations,
    constants: staticValues.value.constants, metadata: staticValues.value.metadata, initialization, referenceOutputs } };
}
