import type { DataflowAccount, DataflowResult, DataflowStop } from "../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork } from "../dataflow/index.js";
import type { UnitRequest } from "../diag/contract.js";
import { hostDiagnosticCode, throwInvariant } from "../diag/index.js";
import type { NodeId, NodeRef } from "../ids/contract.js";
import type { CallExpression, CheckedPhase, HirApplication, HirCallableEndpoint, HirConstructSelection, NewExpression } from "../ir-hir/contract.js";
import type { ApplicationDecision, ClassMethodSlot, RuleTable } from "../ir-infer/contract.js";
import type { ExecutionDispatchAt, SummaryKey } from "../ir-facts/contract.js";
import { admitArtifactIdentity, admitBindingIdentity, admitSummaryIdentity } from "../ir-facts/index.js";
import type { ResolvedCallee, TirBody, TirVirtualApplication, TypedPhase } from "../ir-tir/contract.js";
import type { BodyInstance, Execution, MemberInventory, Signature, SignatureRequest } from "../ir-types/contract.js";
import { bindingVectorKey, compareAdmittedMemberKeys, executionKey, readSignature, readType } from "../ir-types/index.js";
import type { CheckedSourceViews } from "./checked-inputs.js";
import type { SourceBarrier } from "./source-barrier.js";

export type DispatchIndex = Map<string, Map<NodeId, Execution>>;

export function retainDispatch(account: DataflowAccount, index: DispatchIndex | null, dependent: Execution, at: NodeRef,
  target: Execution): DataflowResult<DispatchIndex> {
  const stop = chargeWork(account, 1) ?? admitSummaryIdentity({ kind: "body", execution: dependent }, account);
  if (stop !== null) return stop;
  const site = chargeWork(account, at.body.length);
  if (site !== null) return site;
  if (dependent.instance.body !== at.body)
    return throwInvariant({ owner: "pipeline", query: null, origin: null, message: "A dispatch retains its actual caller occurrence." });
  const key = executionKey(dependent);
  const prior = index?.get(key);
  if (prior?.has(at.node) === true)
    return throwInvariant({ owner: "pipeline", query: null, origin: null, message: "A virtual occurrence has one actual reached execution." });
  const retain = chargeResultEntries(account, 1 + (index === null ? 2 : 0) + (prior === undefined ? 2 : 0));
  if (retain !== null) return retain;
  const result = index ?? new Map<string, Map<NodeId, Execution>>();
  const rows = prior ?? new Map<NodeId, Execution>();
  rows.set(at.node, target);
  if (prior === undefined) result.set(key, rows);
  return { kind: "complete", value: result };
}

const noDispatch: ExecutionDispatchAt = account => accountFailure(account) ?? { kind: "complete", value: null };

export function dispatchReader(index: DispatchIndex | null): ExecutionDispatchAt {
  if (index === null) return noDispatch;
  return (account, execution, at) => {
    const prior = chargeWork(account, 1);
    if (prior !== null) return prior;
    const paid = chargeWork(account, 1 + at.body.length) ?? admitSummaryIdentity({ kind: "body", execution }, account);
    if (paid !== null) return paid;
    return { kind: "complete", value: execution.instance.body === at.body ? index.get(executionKey(execution))?.get(at.node) ?? null : null };
  };
}

interface DispatchDeps {
  readonly account: DataflowAccount;
  readonly source: SourceBarrier;
  readonly sources: CheckedSourceViews;
  readonly readDeclared: (request: SignatureRequest) => Signature | null;
  readonly memberInventory: (node: NodeId) => MemberInventory | null;
  readonly receiverCallAt: (at: NodeRef, callee: ResolvedCallee) => SummaryKey | null;
  readonly correspond: RuleTable<never>["correspondImplementation"];
  readonly unit: UnitRequest;
}

interface VirtualDispatch {
  readonly instance: BodyInstance;
  readonly signature: Signature;
  readonly authored: HirApplication;
  readonly decision: ApplicationDecision;
}

const sameEndpoint = (left: HirCallableEndpoint, right: HirCallableEndpoint): boolean =>
  left.role === right.role && left.signature === right.signature && left.declaration === right.declaration && left.body === right.body;

function capturedAllocation(node: NewExpression<CheckedPhase>): HirConstructSelection | null {
  const fact = node.tsonic.application;
  return fact.kind === "available" && fact.value.kind === "construct" ? fact.value.selection : null;
}

function returnedAllocation(deps: DispatchDeps, at: NodeRef, producer: CallExpression<TypedPhase>):
  DataflowResult<HirConstructSelection | null> {
  const { account, sources, source } = deps;
  const initial = chargeWork(account, 2);
  if (initial !== null) return initial;
  const phase = producer.tsonic;
  if (!("application" in phase)) return { kind: "complete", value: null };
  const application = phase.application;
  if (application.kind !== "decided") return { kind: "complete", value: null };
  const selected = application.decision;
  if ("kind" in selected) return { kind: "complete", value: null };
  const { callee } = selected;
  if (callee.activation === null) return { kind: "complete", value: null };
  const target = deps.receiverCallAt(at, callee);
  const stopped = accountFailure(account);
  if (stopped !== null) return stopped;
  if (target?.kind !== "body") return { kind: "complete", value: null };
  const body = target.execution.instance.body;
  const entered = chargeWork(account, 3 + body.length);
  if (entered !== null) return entered;
  const checked = sources.bodies.get(body);
  if (checked === undefined) return { kind: "complete", value: null };
  const { root, owner } = checked;
  const decision = callee.decision;
  if (root.kind !== "Block" || owner !== decision.api.declaration || checked.body !== body
    || checked.asynchronous || checked.generator) return { kind: "complete", value: null };
  const statements = root.statements.nodes;
  if (statements.length !== 1) return { kind: "complete", value: null };
  const statement = chargeWork(account, 1);
  if (statement !== null) return statement;
  const actual = statements[0];
  if (actual?.kind !== "ReturnStatement" || actual.parent !== root.id) return { kind: "complete", value: null };
  let value = actual.expression;
  if (value === null) return { kind: "complete", value: null };
  while (value.kind === "ParenthesizedExpression") {
    const wrapper = chargeWork(account, 1);
    if (wrapper !== null) return wrapper;
    value = value.expression;
  }
  if (value.kind !== "NewExpression") return { kind: "complete", value: null };
  const read = chargeWork(account, 3 + body.length);
  if (read !== null) return read;
  if (sources.nodeOf({ kind: "body", value: { body, node: value.id } }) !== value) return { kind: "complete", value: null };
  const allocated = capturedAllocation(value);
  const signature = readSignature(source.types, decision.completion.signature);
  return { kind: "complete", value: allocated !== null && allocated.instance === signature.result
    && phase.type === signature.result ? allocated : null };
}

export function resolveVirtualDispatch(deps: DispatchDeps, body: TirBody, at: NodeRef, call: CallExpression<TypedPhase>,
  application: TirVirtualApplication): DataflowResult<VirtualDispatch> {
  const { account, sources, source } = deps;
  const read = (work = 1) => chargeWork(account, work);
  const fail = (message: string): never => throwInvariant({ owner: "pipeline", query: null, origin: call.origin, message });
  const crossed = () => fail("A virtual application must retain its actual checked call and receiver occurrence.");
  const unproved = (): DataflowStop => {
    const paid = read() ?? chargeResultEntries(account, 9);
    if (paid !== null) return paid;
    const code = hostDiagnosticCode("TSONIC_NO_APPLICABLE_NATIVE_CANDIDATE");
    return { kind: "refused", diagnostics: [{
      code: { kind: "host", name: code, rendered: code }, severity: "error", site: { kind: "source", origin: call.origin },
      source: "pipeline", evidence: [], message: "The virtual call has no verified construction and placed implementation for its actual receiver.",
      arguments: [], related: [], fix: null,
    }] };
  };
  const start = read();
  if (start !== null) return start;
  const { body: caller, node: occurrence } = at;
  const callRead = read(caller.length);
  if (callRead !== null) return callRead;
  if (caller !== body.body || occurrence !== call.id) return crossed();
  const original = sources.nodeOf({ kind: "body", value: at });
  if (original?.kind !== "CallExpression" || original.questionDotToken !== null) return crossed();
  const captured = original.tsonic.application;
  const authored = captured.kind === "available" ? captured.value : null;
  const callee = application.callee;
  if (authored?.kind !== "call") return crossed();
  const receiverNode = authored.receiver;
  if (receiverNode === null || receiverNode !== callee.receiver) return crossed();
  const accessRead = read();
  if (accessRead !== null) return accessRead;
  let access = original.expression;
  let typedAccess = call.expression;
  while (access.kind === "ParenthesizedExpression" || typedAccess.kind === "ParenthesizedExpression") {
    const wrapper = read(2);
    if (wrapper !== null) return wrapper;
    if (access.kind !== "ParenthesizedExpression" || typedAccess.kind !== "ParenthesizedExpression"
      || typedAccess.id !== access.id) return crossed();
    access = access.expression;
    typedAccess = typedAccess.expression;
  }
  if (access.kind !== "PropertyAccessExpression" || typedAccess.kind !== "PropertyAccessExpression"
    || access.id !== typedAccess.id || access.questionDotToken !== null) return crossed();
  const receiverRead = read(2 + 2 * caller.length);
  if (receiverRead !== null) return receiverRead;
  let receiver = access.expression;
  let typedReceiver = typedAccess.expression;
  if (receiver.id !== receiverNode || typedReceiver.id !== receiver.id
    || sources.nodeOf({ kind: "body", value: { body: caller, node: access.id } }) !== access
    || sources.nodeOf({ kind: "body", value: { body: caller, node: receiver.id } }) !== receiver)
    return crossed();
  while (receiver.kind === "ParenthesizedExpression" || typedReceiver.kind === "ParenthesizedExpression") {
    const wrapper = read(2);
    if (wrapper !== null) return wrapper;
    if (receiver.kind !== "ParenthesizedExpression" || typedReceiver.kind !== "ParenthesizedExpression"
      || typedReceiver.id !== receiver.id) return crossed();
    receiver = receiver.expression;
    typedReceiver = typedReceiver.expression;
  }
  if (receiver.kind !== "NewExpression" && receiver.kind !== "CallExpression") return unproved();
  const allocationRead = read(2 + caller.length);
  if (allocationRead !== null) return allocationRead;
  if (typedReceiver.kind !== receiver.kind || typedReceiver.id !== receiver.id
    || sources.nodeOf({ kind: "body", value: { body: caller, node: receiver.id } }) !== receiver)
    return crossed();
  let reached: HirConstructSelection | null;
  if (receiver.kind === "NewExpression" && typedReceiver.kind === "NewExpression") reached = capturedAllocation(receiver);
  else if (typedReceiver.kind === "CallExpression") {
    const returned = returnedAllocation(deps, { body: caller, node: receiver.id }, typedReceiver);
    if (returned.kind !== "complete") return returned;
    reached = returned.value;
  } else return crossed();
  if (reached === null) return unproved();
  const { carrier, decision } = callee;
  const { targetClass, instance } = reached;
  const owner = targetClass.owner;
  let shapeWork = 5 + owner.length;
  if (typedReceiver.kind === "NewExpression") {
    const constructedPhase = typedReceiver.tsonic;
    const { decision: construction, receiver: actual } = constructedPhase.classConstruction;
    if (construction.execution.kind !== "allocation") return unproved();
    const selected = construction.selection;
    const selectedClass = selected.targetClass;
    shapeWork += selectedClass.owner.length + actual.declaration.owner.length + reached.originalOwner.owner.length + selected.originalOwner.owner.length;
    const selectedRead = read(shapeWork);
    if (selectedRead !== null) return selectedRead;
    if (selectedClass.owner !== owner || selectedClass.node !== targetClass.node
      || actual.declaration.owner !== owner || actual.declaration.node !== targetClass.node
      || selected.originalOwner.owner !== reached.originalOwner.owner || selected.originalOwner.node !== reached.originalOwner.node
      || selected.originalSignature !== reached.originalSignature || selected.instance !== instance
      || constructedPhase.type !== instance || actual.storage !== instance)
      return unproved();
  } else {
    const selectedRead = read(shapeWork);
    if (selectedRead !== null) return selectedRead;
  }
  const klass = sources.nodeOf({ kind: "item", value: targetClass });
  const term = readType(source.types, instance);
  if (klass?.kind !== "ClassDeclaration" && klass?.kind !== "ClassExpression" || klass.tsonic.definition !== owner
    || term.kind !== "declared" || term.facet !== "instance" || term.extent !== null || term.definition !== owner || carrier !== instance)
    return unproved();

  const slotRead = read(2);
  if (slotRead !== null) return slotRead;
  const { api, advertised } = decision;
  const slotIdentity = read(api.declaration.length + advertised.declaration.length);
  if (slotIdentity !== null) return slotIdentity;
  const typedMember = typedAccess.tsonic;
  const checkedMember = access.tsonic;
  if (typedMember.role !== "value" || checkedMember.role !== "value") return crossed();
  const picked = typedMember.selection;
  const origins = checkedMember.origins;
  if (picked.kind !== "decided" || origins.kind !== "available") return crossed();
  const member = picked.decision.decision;
  if (member.location.kind !== "method" || member.location.call.body !== caller || member.location.call.node !== occurrence
    || member.primary !== api.declaration) return crossed();
  if (api.role !== "api-body" || api.body === null || !sameEndpoint(api, advertised)) return unproved();
  const candidateRead = read(2);
  if (candidateRead !== null) return candidateRead;
  const candidateList = authored.candidates;
  const chosenOrdinal = decision.candidate;
  if (candidateList.kind !== "available" || !Number.isSafeInteger(chosenOrdinal) || chosenOrdinal < 0
    || Object.is(chosenOrdinal, -0)) return crossed();
  const candidates = sources.bodies.get(caller)?.candidateLists[candidateList.value];
  if (candidates?.id !== candidateList.value) return crossed();
  const candidate = candidates.candidates[chosenOrdinal];
  if (candidate?.declaration !== advertised.declaration || candidate.ordinal !== chosenOrdinal
    || candidate.appliedSignature.kind !== "available" || candidate.bindings.kind !== "available") return crossed();
  const implementationBindings = decision.implementationBindings;
  const boundCandidate = candidate.bindings.value;
  if (boundCandidate !== implementationBindings || decision.bindings !== implementationBindings) {
    const operands = admitBindingIdentity(implementationBindings, account)
      ?? (boundCandidate === implementationBindings ? null : admitBindingIdentity(boundCandidate, account))
      ?? (decision.bindings === boundCandidate || decision.bindings === implementationBindings ? null : admitBindingIdentity(decision.bindings, account));
    if (operands !== null) return operands;
    const implementationKey = bindingVectorKey(implementationBindings);
    const capturedKey = boundCandidate === implementationBindings ? implementationKey : bindingVectorKey(boundCandidate);
    const advertisedKey = decision.bindings === boundCandidate ? capturedKey
      : decision.bindings === implementationBindings ? implementationKey : bindingVectorKey(decision.bindings);
    if (capturedKey !== implementationKey || advertisedKey !== implementationKey) return unproved();
  }
  let declared = false;
  const declaredOrigins = origins.value;
  for (let index = 0; index < declaredOrigins.length; index += 1) {
    const paid = read();
    if (paid !== null) return paid;
    const origin = declaredOrigins[index];
    if (origin?.kind !== "declared") continue;
    const key = read(origin.declaration.length);
    if (key !== null) return key;
    if (origin.declaration === api.declaration) { declared = true; break; }
  }
  if (!declared) return crossed();
  const ownerRead = read(2 + api.body.length);
  if (ownerRead !== null) return ownerRead;
  const methodRef = sources.declarationSourceOf(api.declaration);
  const method = methodRef === null ? null : sources.nodeOf(methodRef);
  const implementation = sources.bodies.get(api.body);
  if (method?.kind !== "MethodDeclaration") return unproved();
  const checkedMethod = method.tsonic;
  if (checkedMethod.definition !== api.declaration
    || checkedMethod.parent !== owner || method.parent !== klass.id || method.origin.module !== klass.origin.module
    || implementation?.owner !== api.declaration || implementation.root !== method.body) return unproved();
  let ordinal = 0;
  let endpoint: HirCallableEndpoint | null = null;
  const endpoints = checkedMethod.signatures;
  for (let index = 0; index < endpoints.length; index += 1) {
    const paid = read();
    if (paid !== null) return paid;
    const entry = endpoints[index];
    if (entry === undefined) return fail("The checked method endpoint inventory must be dense.");
    if (entry.role !== api.role) continue;
    const identity = read(entry.declaration.length + (entry.body?.length ?? 0));
    if (identity !== null) return identity;
    if (sameEndpoint(entry, api)) { endpoint = entry; break; }
    ordinal += 1;
  }
  if (endpoint === null) return crossed();
  const inventoryRead = read(1 + caller.length) ?? admitArtifactIdentity(body.bindings, account);
  if (inventoryRead !== null) return inventoryRead;
  const inventory = deps.memberInventory(access.id);
  if (inventory?.receiver !== instance || inventory.completeness.kind !== "complete")
    return fail("A virtual call requires its actual ready member inventory.");
  const members = inventory.members;
  let memberIndex = 0;
  for (; memberIndex < members.length; memberIndex += 1) {
    const paid = read();
    if (paid !== null) return paid;
    const row = members[memberIndex];
    if (row === undefined) return fail("Ready method inventory rows must be dense.");
    let stopped: DataflowStop | null = null;
    const order = compareAdmittedMemberKeys(member.key, row.key, work => (stopped ??= read(work)) === null);
    if (stopped !== null) return stopped;
    if (order === 0) break;
  }
  if (memberIndex === members.length) return crossed();
  const slotReserve = read(2) ?? chargeResultEntries(account, 6);
  if (slotReserve !== null) return slotReserve;
  const request: SignatureRequest = { definition: endpoint.declaration, endpoint: endpoint.role, ordinal,
    bindings: { kind: "instantiated", bindings: implementationBindings } };
  const placementRead = admitArtifactIdentity(request.bindings, account) ?? read(request.definition.length);
  if (placementRead !== null) return placementRead;
  const signature = deps.readDeclared(request);
  const scope = source.descriptions.get(request.definition)?.generics;
  if (signature === null || signature.id !== decision.completion.signature || scope === undefined)
    return fail("A virtual call requires its actual completed placed method signature.");
  const slot: ClassMethodSlot = { inventory, member: memberIndex, declaringInstance: instance, endpoint,
    placement: { request, signature }, scope };
  const correspondence = deps.correspond({ context: { origin: original.origin, occurrence: at, bindings: body.lexicalBindings },
    reached: instance, heritage: [], advertised: slot, implementation: slot }, { typeWork: source.typeWork, unit: deps.unit });
  if (correspondence.kind === "refused") return correspondence;
  const retain = chargeResultEntries(account, 1);
  if (retain !== null) return retain;
  return { kind: "complete", value: { instance: correspondence.value.body, signature: correspondence.value.implementation.signature, authored, decision } };
}
