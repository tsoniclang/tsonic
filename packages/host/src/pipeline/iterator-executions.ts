import type { DataflowResult, DataflowStop } from "../dataflow/contract.js";
import { chargeResultEntries, chargeWork } from "../dataflow/index.js";
import { hostDiagnosticCode, resourceLimitDiagnostic, throwInvariant } from "../diag/index.js";
import type { NodeRef, SourceNodeRef, TyId } from "../ids/contract.js";
import type { CheckedPhase, ClassDeclaration, ClassExpression, ForOfStatement, HirCallableEndpoint, HirCoreCarrier } from "../ir-hir/contract.js";
import type { SummaryKey } from "../ir-facts/contract.js";
import { admitArtifactIdentity, admitBindingIdentity } from "../ir-facts/index.js";
import type { AppliedIteratorCall, IteratorCallDecision, IteratorCallRequest } from "../ir-infer/contract.js";
import type { TirBody, TypedPhase } from "../ir-tir/contract.js";
import type { BindingScope, BodyInstance, Execution, ReachedClass, Signature, SignatureRequest } from "../ir-types/contract.js";
import { bindingVectorKey, projectBindingValues, readSignature } from "../ir-types/index.js";
import type { DependencyDeps } from "../summaries/contract.js";
import type { DispatchDeps, ReachedDispatch } from "./receiver-dispatch.js";
import { returnedBodyAllocation, withClassDispatchReceiver, withReachedSlot } from "./receiver-dispatch.js";

function resolveIteratorDispatch(deps: DispatchDeps, execution: Execution, body: TirBody, at: NodeRef,
  loop: ForOfStatement<TypedPhase>, original: ForOfStatement<CheckedPhase>, carrier: TyId, endpoint: HirCallableEndpoint,
  request: SignatureRequest, signature: Signature, acquisition: SummaryKey | null): DataflowResult<ReachedDispatch> {
  const { account, sources, source } = deps;
  const invalid = (message: string): never => throwInvariant({ owner: "pipeline", query: null, origin: original.origin, message });
  const crossed = () => invalid("An iterator requires the implementation of its actual selected method.");
  const unproved = (): DataflowStop => {
    const paid = chargeWork(account, 1) ?? chargeResultEntries(account, 9);
    if (paid !== null) return paid;
    const code = hostDiagnosticCode("TSONIC_NO_APPLICABLE_NATIVE_CANDIDATE");
    return { kind: "refused", diagnostics: [{ code: { kind: "host", name: code, rendered: code }, severity: "error",
      site: { kind: "source", origin: original.origin }, source: "pipeline", evidence: [],
      message: "The selected iterator method has no verified implementation for its reached receiver.", arguments: [], related: [], fix: null }] };
  };
  const select = (instance: TyId, klass: ClassDeclaration<CheckedPhase> | ClassExpression<CheckedPhase>,
    contextual: ReachedClass | undefined): DataflowResult<ReachedDispatch> => {
    const paid = chargeWork(account, 5 + endpoint.declaration.length);
    if (paid !== null) return paid;
    const site = sources.declarationSourceOf(endpoint.declaration);
    const method = site === null ? null : sources.nodeOf(site);
    if (method?.kind !== "MethodDeclaration" || endpoint.body === null || method.tsonic.definition !== endpoint.declaration
      || method.tsonic.parent !== klass.tsonic.definition || method.parent !== klass.id || method.origin.module !== klass.origin.module
      || method.body === null || sources.bodies.get(endpoint.body)?.root !== method.body) return unproved();
    const scope = source.descriptions.get(endpoint.declaration)?.generics;
    if (scope === undefined) return crossed();
    const members = deps.queries.membersOf(instance);
    if (members.kind !== "complete") return members;
    const inventory = members.value;
    if (inventory.receiver !== instance || inventory.completeness.kind !== "complete") return unproved();
    for (let index = 0; index < inventory.members.length; ++index) {
      const row = chargeWork(account, 2);
      if (row !== null) return row;
      const entry = inventory.members[index];
      if (entry === undefined) return crossed();
      if (entry.kind !== "method") continue;
      const origins = entry.readOrigins;
      for (let position = 0; position < origins.length; ++position) {
        const read = chargeWork(account, 1 + endpoint.declaration.length);
        if (read !== null) return read;
        const origin = origins[position];
        if (origin?.kind !== "declared" || origin.declaration !== endpoint.declaration) continue;
        const reserve = chargeResultEntries(account, 4);
        if (reserve !== null) return reserve;
        return withReachedSlot(deps, { origin: original.origin, occurrence: at, bindings: body.lexicalBindings },
          { inventory, member: index, declaringInstance: instance, endpoint, placement: { request, signature }, scope },
          "method", "class", contextual, invalid, unproved, (instance, signature, reachedClass) =>
            ({ kind: "complete", value: reachedClass === undefined ? { instance, signature } : { instance, signature, reachedClass } }));
      }
    }
    return unproved();
  };
  if (acquisition === null)
    return withClassDispatchReceiver(deps, execution, body, carrier, original.expression, loop.expression, crossed, unproved, select);
  if (acquisition.kind !== "body") return unproved();
  const read = chargeWork(account, 4 + acquisition.execution.instance.body.length) ?? admitArtifactIdentity(acquisition.execution.instance.bindings, account);
  if (read !== null) return read;
  const owner = sources.bodies.get(acquisition.execution.instance.body);
  if (owner === undefined) return crossed();
  const returned = returnedBodyAllocation(deps, acquisition, owner.owner, () => carrier);
  if (returned.kind !== "complete") return returned;
  if (returned.value === null) return unproved();
  const retained = chargeWork(account, 3 + returned.value.targetClass.owner.length);
  if (retained !== null) return retained;
  const klass = sources.nodeOf({ kind: "item", value: returned.value.targetClass });
  if (klass?.kind !== "ClassDeclaration" && klass?.kind !== "ClassExpression" || klass.tsonic.definition !== returned.value.targetClass.owner) return crossed();
  return select(returned.value.instance, klass, undefined);
}

export function prepareIteratorEntries(deps: DispatchDeps, execution: Execution, body: TirBody,
  at: NodeRef, loop: ForOfStatement<TypedPhase>, acquire: IteratorCallDecision,
  retainDeclared: (role: IteratorCallRequest["role"], request: SignatureRequest, signature: Signature, site: SourceNodeRef, scope: BindingScope,
    method: HirCoreCarrier, application: AppliedIteratorCall) => DataflowResult<SummaryKey>,
  retainReached: (role: IteratorCallRequest["role"], instance: BodyInstance, signature: Signature, reached: ReachedClass | undefined) => DataflowResult<SummaryKey>):
  ReturnType<DependencyDeps["iteratorAt"]> {
  const { account, sources, source, queries: dispatchQueries, unit, readDeclared } = deps;
  const invalid = (): never => throwInvariant({ owner: "pipeline", query: null, origin: null,
    message: "A selected iterator requires the completed signature for its actual loop, role and receiver." });
  const start = chargeWork(account, 1) ?? chargeWork(account, 9 + at.body.length);
  if (start !== null) return start;
  const original = sources.nodeOf({ kind: "body", value: at });
  const calls = dispatchQueries.iteratorCallsOf(at);
  if (original?.kind !== "ForOfStatement" || loop.id !== at.node || body.body !== at.body
    || loop.expression.id !== original.expression.id || original.awaitModifier !== null || loop.tsonic.role !== "iterator"
    || calls === null) return invalid();
  const iteration = original.tsonic.iteration;
  if (iteration.kind !== "available" || iteration.value.mechanism.kind !== "synchronous-iterator-protocol"
    || iteration.value.subject !== original.expression.id || iteration.value.mechanism.execution.kind !== "selected") return invalid();
  const observed = iteration.value.mechanism.execution;
  const applied = loop.tsonic.calls;
  const setup = chargeResultEntries(account, 1);
  if (setup !== null) return setup;
  const resolve = (role: IteratorCallRequest["role"], decision: IteratorCallDecision, acquisition: SummaryKey | null): DataflowResult<SummaryKey> => {
    const admitted = chargeWork(account, 9);
    if (admitted !== null) return admitted;
    const selected = calls[role];
    if (selected === null) return invalid();
    const evidence = selected.kind === "iterator-result" ? selected.request : selected;
    const proof = evidence.call;
    const originalRole = role === "close" ? observed.close.kind === "none" ? null : observed.close.call : observed[role];
    const actualRole = role === "close" ? applied.close?.call : applied[role];
    const endpoint = decision.endpoint;
    const expected = proof.request;
    if (actualRole !== decision || originalRole !== proof.original || proof.selection.occurrence.body !== at.body
      || proof.selection.occurrence.node !== at.node || proof.selection.role !== role || evidence.error !== null
      || evidence.origin.request !== proof.unit || evidence.origin.position.kind !== "result" || expected.bindings.kind !== "instantiated"
      || proof.endpoint.declaration !== endpoint.declaration || proof.endpoint.body !== endpoint.body
      || proof.endpoint.role !== endpoint.role || expected.definition !== endpoint.declaration || expected.endpoint !== endpoint.role
      || role === "close" && proof.optional !== applied.close?.optional) return invalid();
    const carrier = role === "acquire" ? applied.receiver : readSignature(source.types, applied.acquire.signature).result;
    const admittedBindings = chargeWork(account, 1 + expected.definition.length)
      ?? admitArtifactIdentity(expected.bindings, account) ?? admitBindingIdentity(decision.bindings, account);
    if (admittedBindings !== null) return admittedBindings;
    if (readDeclared(expected) !== evidence.signature) return invalid();
    const bindingKey = bindingVectorKey(decision.bindings);
    let request = expected;
    let signature = evidence.signature;
    if (bindingKey !== bindingVectorKey(expected.bindings.bindings) || selected.signature.id !== decision.signature
      || proof.receiver !== carrier || proof.endpoint.signature !== endpoint.signature) {
      const prepare = chargeWork(account, 7) ?? chargeResultEntries(account, 5);
      if (prepare !== null) return prepare;
      const projected = projectBindingValues(source.types, { types: [proof.receiver], signatures: [selected.signature.id, signature.id, proof.endpoint.signature],
        bindings: [expected.bindings.bindings] }, body.lexicalBindings, dispatchQueries.typeExpansion,
      { work: cost => chargeWork(account, cost), retain: cost => chargeResultEntries(account, cost) });
      if (projected.kind !== "complete") {
        if (projected.kind !== "resource-limit" || projected.dimension === "work" || projected.dimension === "state"
          || projected.dimension === "result-entries") return projected;
        return { kind: "refused", diagnostics: [resourceLimitDiagnostic({ owner: "pipeline", limit: projected.dimension,
          maximum: projected.maximum, site: { kind: "source", origin: original.origin }, unit: { request: unit, position: { kind: "result" } } })] };
      }
      const bindings = projected.value.bindings[0];
      if (bindings == null || projected.value.types[0] !== carrier || projected.value.signatures[0] !== decision.signature
        || projected.value.signatures[2] !== endpoint.signature) return invalid();
      const paid = admitBindingIdentity(bindings, account) ?? chargeResultEntries(account, 2);
      if (paid !== null) return paid;
      if (bindingVectorKey(bindings) !== bindingKey) return invalid();
      request = { definition: expected.definition, endpoint: expected.endpoint, ordinal: expected.ordinal,
        bindings: { kind: "instantiated", bindings: decision.bindings } };
      const completed = dispatchQueries.signatureOf(request);
      if (completed.kind !== "complete") return completed;
      signature = completed.value;
      if (signature.id !== projected.value.signatures[1]) return invalid();
    }
    const methodRead = chargeWork(account, 3 + request.definition.length);
    if (methodRead !== null) return methodRead;
    const site = sources.declarationSourceOf(request.definition);
    const method = site === null ? null : sources.nodeOf(site);
    const scope = source.descriptions.get(request.definition)?.generics;
    if (site?.kind !== "item" || site.value.node !== proof.original.declaration.node || site.value.owner !== proof.original.declaration.owner
      || method?.kind !== "MethodSignature" && method?.kind !== "MethodDeclaration" || scope === undefined) return invalid();
    if (endpoint.body === null) return retainDeclared(role, request, signature, site, scope, method.tsonic, evidence);
    const target = resolveIteratorDispatch(deps, execution, body, at, loop, original, carrier, endpoint, request, signature, acquisition);
    if (target.kind !== "complete") return target;
    const { instance, signature: implementation, reachedClass } = target.value;
    return retainReached(role, instance, implementation, reachedClass);
  };
  const acquired = resolve("acquire", acquire, null);
  if (acquired.kind !== "complete") return acquired;
  const retain = chargeResultEntries(account, 2);
  if (retain !== null) return retain;
  return { kind: "complete", value: { acquisition: acquired.value,
    onIterator: (role, decision) => resolve(role, decision, acquired.value) } };
}
