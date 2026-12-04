import type { DataflowAccount, DataflowResult, DataflowStop } from "../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork } from "../dataflow/index.js";
import type { UnitRequest } from "../diag/contract.js";
import { hostDiagnosticCode, resourceLimitDiagnostic, throwInvariant } from "../diag/index.js";
import type { DefId, ItemNodeRef, NodeId, NodeRef, TyId } from "../ids/contract.js";
import { encodeKey } from "../ids/index.js";
import type { CallExpression, CheckedPhase, HirApplication, HirCallableEndpoint, HirConstructSelection, NewExpression } from "../ir-hir/contract.js";
import type { ApplicationDecision, AppliedClassBase, ClassDispatchSlot, ClassHeritage, ClassHeritageRequest, RuleTable } from "../ir-infer/contract.js";
import type { ExecutionClassPlacementAt, ExecutionDispatchAt, ExecutionDispatchSelection, SummaryKey } from "../ir-facts/contract.js";
import { admitArtifactIdentity, admitBindingIdentity, admitSummaryIdentity } from "../ir-facts/index.js";
import type { ResolvedCallee, TirBody, TirVirtualApplication, TypedPhase } from "../ir-tir/contract.js";
import type { BindingVector, BodyEntry, BodyInstance, Execution, MemberInventory, ReachedClass, Signature, SignatureRequest, TypeBinding, TypeExpansionLimits } from "../ir-types/contract.js";
import { bindingVectorKey, compareAdmittedMemberKeys, executionKey, instanceKey, prepareClassBindings, projectBindingScope, projectBindingValues, readSignature, readType } from "../ir-types/index.js";
import type { CheckedSourceViews } from "./checked-inputs.js";
import type { SourceBarrier } from "./source-barrier.js";

export type DispatchIndex = Map<string, Map<NodeId, ExecutionDispatchSelection>>;
export type ClassPlacementIndex = Map<string, Execution>;

const placementKey = (caller: Execution, at: NodeRef, entry: BodyEntry): string =>
  encodeKey([executionKey(caller), at.node, instanceKey(entry.instance), entry.provided]);

export function retainClassPlacement(account: DataflowAccount, index: ClassPlacementIndex | null, caller: Execution, at: NodeRef,
  target: Execution): DataflowResult<ClassPlacementIndex> {
  const read = chargeWork(account, 1 + at.body.length) ?? admitSummaryIdentity({ kind: "body", execution: caller }, account)
    ?? admitSummaryIdentity({ kind: "body", execution: target }, account);
  if (read !== null) return read;
  if (caller.instance.body !== at.body || target.reachedClass === undefined)
    return throwInvariant({ owner: "pipeline", query: null, origin: null, message: "A contextual placement retains its actual caller and reached class." });
  const key = placementKey(caller, at, target);
  if (index?.has(key) === true)
    return throwInvariant({ owner: "pipeline", query: null, origin: null, message: "A contextual placement retains one exact execution." });
  const retain = chargeResultEntries(account, index === null ? 3 : 1);
  if (retain !== null) return retain;
  const ready = index ?? new Map<string, Execution>();
  ready.set(key, target);
  return { kind: "complete", value: ready };
}

const unqualifiedPlacement: ExecutionClassPlacementAt = account => accountFailure(account) ?? { kind: "complete", value: null };

export function classPlacementReader(index: ClassPlacementIndex | null): ExecutionClassPlacementAt {
  if (index === null) return unqualifiedPlacement;
  return (account, caller, at, entry) => {
    const read = chargeWork(account, 1 + at.body.length) ?? admitSummaryIdentity({ kind: "body", execution: caller }, account);
    if (read !== null) return read;
    if (caller.instance.body !== at.body) return { kind: "complete", value: null };
    const lexical = chargeWork(account, 1 + entry.instance.body.length) ?? admitArtifactIdentity(entry.instance.bindings, account);
    if (lexical !== null) return lexical;
    return { kind: "complete", value: index.get(placementKey(caller, at, entry)) ?? null };
  };
}

export function retainDispatch(account: DataflowAccount, index: DispatchIndex | null, dependent: Execution, at: NodeRef,
  target: Execution, signature: ExecutionDispatchSelection["signature"]): DataflowResult<DispatchIndex> {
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
  const retain = chargeResultEntries(account, 2 + (index === null ? 2 : 0) + (prior === undefined ? 2 : 0));
  if (retain !== null) return retain;
  const result = index ?? new Map<string, Map<NodeId, ExecutionDispatchSelection>>();
  const rows = prior ?? new Map<NodeId, ExecutionDispatchSelection>();
  rows.set(at.node, { execution: target, signature });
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

export interface DispatchQueries {
  readonly typeExpansion: TypeExpansionLimits;
  readonly membersOf: (type: TyId) => DataflowResult<MemberInventory>;
  readonly heritageOf: (request: ClassHeritageRequest) => DataflowResult<ClassHeritage>;
  readonly signatureOf: (request: SignatureRequest) => DataflowResult<Signature>;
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
  readonly queries: DispatchQueries;
}

interface VirtualDispatch {
  readonly instance: BodyInstance;
  readonly signature: Signature;
  readonly authored: HirApplication;
  readonly decision: ApplicationDecision;
  readonly reachedClass?: ReachedClass;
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

function reachedSlot(deps: DispatchDeps, reached: ReachedClass, advertised: ClassDispatchSlot, invalid: (message: string) => never):
  DataflowResult<{ readonly slot: ClassDispatchSlot; readonly heritage: readonly AppliedClassBase[] } | null> {
  const { account, source, sources, queries } = deps;
  const admit = (work = 1, entries = 0): DataflowStop | null =>
    chargeWork(account, work) ?? (entries === 0 ? null : chargeResultEntries(account, entries));
  const missing: DataflowResult<null> = { kind: "complete", value: null };
  const start = admit(2);
  if (start !== null) return start;
  const advertisedMember = advertised.inventory.members[advertised.member];
  if (advertisedMember === undefined) return invalid("The selected advertised slot must be present.");
  const ready = queries.membersOf(reached.type);
  if (ready.kind !== "complete") return ready;
  const inventory = ready.value;
  if (inventory.receiver !== reached.type || inventory.completeness.kind !== "complete") return missing;
  let slotIndex = 0;
  for (; slotIndex < inventory.members.length; slotIndex += 1) {
    const read = admit();
    if (read !== null) return read;
    const other = inventory.members[slotIndex];
    if (other === undefined) return invalid("A reached member inventory must be dense.");
    let stop: DataflowStop | null = null;
    const order = compareAdmittedMemberKeys(advertisedMember.key, other.key, work => (stop ??= admit(work)) === null);
    if (stop !== null) return stop;
    if (order === 0) break;
  }
  const member = inventory.members[slotIndex];
  if (member?.kind !== "method" || member.optional) return missing;
  let implementation: { readonly owner: DefId; readonly endpoint: HirCallableEndpoint; readonly ordinal: number } | null = null;
  for (let index = 0; index < member.readOrigins.length; index += 1) {
    const read = admit();
    if (read !== null) return read;
    const origin = member.readOrigins[index];
    if (origin?.kind !== "declared") return missing;
    const name = admit(origin.declaration.length);
    if (name !== null) return name;
    const reference = sources.declarationSourceOf(origin.declaration);
    const method = reference === null ? null : sources.nodeOf(reference);
    if (method?.kind !== "MethodDeclaration" || method.tsonic.definition !== origin.declaration) return missing;
    const owner = method.tsonic.parent;
    if (owner === null || method.body === null) continue;
    const methodScope = admit(1 + owner.length);
    if (methodScope !== null) return methodScope;
    const parent = sources.declarationSourceOf(owner);
    const klass = parent === null ? null : sources.nodeOf(parent);
    if (klass?.kind !== "ClassDeclaration" && klass?.kind !== "ClassExpression" || klass.id !== method.parent
      || klass.origin.module !== method.origin.module || klass.tsonic.definition !== owner) return missing;
    let ordinal = 0;
    for (let position = 0; position < method.tsonic.signatures.length; position += 1) {
      const read = admit();
      if (read !== null) return read;
      const endpoint = method.tsonic.signatures[position];
      if (endpoint === undefined) return invalid("A reached method endpoint inventory must be dense.");
      if (endpoint.role !== "api-body") continue;
      const body = endpoint.body;
      if (body === null) { ++ordinal; continue; }
      const qualified = admit(1 + body.length + endpoint.declaration.length);
      if (qualified !== null) return qualified;
      const actual = sources.bodies.get(body);
      if (endpoint.declaration !== origin.declaration || actual?.owner !== endpoint.declaration || actual.root !== method.body
        || implementation !== null) return missing;
      const retained = admit(0, 1);
      if (retained !== null) return retained;
      implementation = { owner, endpoint, ordinal };
      ++ordinal;
    }
  }
  if (implementation === null) return missing;
  const setup = admit(1, 3);
  if (setup !== null) return setup;
  const scopeOf = (definition: DefId) => source.descriptions.get(definition)?.generics
    ?? invalid("A reached class binding scope must belong to its actual checked owner.");
  const classBindingsOf = prepareClassBindings(reached.bindings, scopeOf, admit, invalid);
  const heritage: AppliedClassBase[] = [];
  const visited = new Set<TyId>();
  let current = reached;
  let applied: ReachedClass | null = null;
  let seenAdvertised = false;
  for (;;) {
    const row = admit(1, 1);
    if (row !== null) return row;
    const term = readType(source.types, current.type);
    if (visited.has(current.type) || term.kind !== "declared" || term.facet !== "instance" || term.extent !== null) return missing;
    visited.add(current.type);
    const identity = admit(term.definition.length);
    if (identity !== null) return identity;
    if (term.definition === implementation.owner) applied = current;
    seenAdvertised ||= current.type === advertised.declaringInstance;
    if (seenAdvertised && applied !== null) break;
    const qualified = admitBindingIdentity(current.bindings, account) ?? admit(0, 1);
    if (qualified !== null) return qualified;
    const selected = queries.heritageOf({ declaration: term.definition, instance: current.type, bindings: current.bindings });
    if (selected.kind !== "complete") return selected;
    const edge = selected.value;
    if (edge.kind !== "base" || edge.instance !== current.type || edge.declaration.owner !== term.definition) return missing;
    const child = admit(1, 2);
    if (child !== null) return child;
    const next = readType(source.types, edge.base);
    if (next.kind !== "declared" || next.facet !== "instance" || next.extent !== null) return missing;
    const bindings = classBindingsOf(edge.base, next.definition, next.arguments);
    if ("kind" in bindings) return bindings;
    heritage.push(edge);
    current = { type: edge.base, bindings };
  }
  const request = advertised.placement.request;
  if (request?.bindings.kind !== "instantiated") return missing;
  const scope = scopeOf(implementation.endpoint.declaration);
  const classBindings = applied.bindings;
  const sourceMethods = request.bindings.bindings.methodBindings;
  if (scope.methodParameters.length !== sourceMethods.length) return missing;
  let complete: BindingVector = classBindings;
  if (sourceMethods.length !== 0) {
    const room = admit(1, 2);
    if (room !== null) return room;
    const methods: TypeBinding[] = [];
    for (let index = 0; index < sourceMethods.length; index += 1) {
      const row = admit(2, 1);
      if (row !== null) return row;
      const source = sourceMethods[index];
      const parameter = scope.methodParameters[index];
      if (source?.kind !== "bound" || parameter === undefined) return missing;
      const identity = admit(parameter.length);
      if (identity !== null) return identity;
      methods.push({ kind: "bound", parameter, type: source.type });
    }
    complete = { classBindings: classBindings.classBindings, methodBindings: methods, capturedBindings: classBindings.capturedBindings,
      selfBindings: classBindings.selfBindings };
  }
  const exact = projectBindingScope(complete, scope, admit);
  if (exact.kind !== "complete") return exact.stop;
  if (exact.value === null) return missing;
  const reserve = admit(1 + implementation.endpoint.declaration.length, 6) ?? admitBindingIdentity(exact.value, account);
  if (reserve !== null) return reserve;
  const placed: SignatureRequest = { definition: implementation.endpoint.declaration, endpoint: implementation.endpoint.role,
    ordinal: implementation.ordinal, bindings: { kind: "instantiated", bindings: exact.value } };
  const signature = queries.signatureOf(placed);
  if (signature.kind !== "complete") return signature;
  return { kind: "complete", value: { heritage, slot: { inventory, member: slotIndex, declaringInstance: applied.type,
    endpoint: implementation.endpoint, placement: { request: placed, signature: signature.value }, scope } } };
}

export function resolveVirtualDispatch(deps: DispatchDeps, execution: Execution, body: TirBody, at: NodeRef, call: CallExpression<TypedPhase>,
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
  if (receiver.kind !== "NewExpression" && receiver.kind !== "CallExpression" && receiver.kind !== "ThisKeyword") return unproved();
  const allocationRead = read(2 + caller.length);
  if (allocationRead !== null) return allocationRead;
  if (typedReceiver.kind !== receiver.kind || typedReceiver.id !== receiver.id
    || sources.nodeOf({ kind: "body", value: { body: caller, node: receiver.id } }) !== receiver)
    return crossed();
  const { carrier, decision } = callee;
  let instance: TyId;
  let targetClass: ItemNodeRef;
  let contextual: ReachedClass | undefined;
  if (receiver.kind === "ThisKeyword" && typedReceiver.kind === "ThisKeyword") {
    const receiverRead = read(3);
    if (receiverRead !== null) return receiverRead;
    const lexical = body.classReceiver;
    const checkedValue = receiver.tsonic;
    const typedValue = typedReceiver.tsonic;
    if (lexical === undefined || checkedValue.role !== "value" || typedValue.role !== "receiver"
      || checkedValue.value.views.read.kind !== "available") return crossed();
    const owner = lexical.declaration.owner;
    const identity = read(2 + owner.length + typedValue.owner.length);
    if (identity !== null) return identity;
    const checkedSelf = readType(source.types, checkedValue.value.views.read.value);
    if (typedValue.owner !== owner || checkedSelf.kind !== "self" || checkedSelf.owner !== owner
      || typedValue.type !== lexical.storage) return crossed();
    instance = lexical.storage;
    targetClass = lexical.declaration;
    contextual = execution.reachedClass;
  } else {
    let reached: HirConstructSelection | null;
    if (receiver.kind === "NewExpression" && typedReceiver.kind === "NewExpression") reached = capturedAllocation(receiver);
    else if (typedReceiver.kind === "CallExpression") {
      const returned = returnedAllocation(deps, { body: caller, node: receiver.id }, typedReceiver);
      if (returned.kind !== "complete") return returned;
      reached = returned.value;
    } else return crossed();
    if (reached === null) return unproved();
    ({ targetClass, instance } = reached);
    const owner = targetClass.owner;
    const shapeWork = 5 + owner.length;
    if (typedReceiver.kind === "NewExpression") {
      const constructedPhase = typedReceiver.tsonic;
      const { decision: construction, receiver: actual } = constructedPhase.classConstruction;
      if (construction.execution.kind !== "allocation") return unproved();
      const selected = construction.selection;
      const selectedClass = selected.targetClass;
      const selectedRead = read(shapeWork + selectedClass.owner.length + actual.declaration.owner.length
        + reached.originalOwner.owner.length + selected.originalOwner.owner.length);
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
  }
  const owner = targetClass.owner;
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
    if (advertisedKey !== implementationKey) return unproved();
    if (capturedKey !== implementationKey) {
      const setup = chargeResultEntries(account, 4);
      if (setup !== null) return setup;
      const applied = projectBindingValues(source.types, { types: [], signatures: [], bindings: [boundCandidate] },
        body.lexicalBindings, deps.queries.typeExpansion, { work: read, retain: count => chargeResultEntries(account, count) });
      if (applied.kind !== "complete") {
        if (applied.kind !== "resource-limit" || applied.dimension === "work" || applied.dimension === "state"
          || applied.dimension === "result-entries") return applied;
        return { kind: "refused", diagnostics: [resourceLimitDiagnostic({ owner: "pipeline", limit: applied.dimension,
          maximum: applied.maximum, site: { kind: "source", origin: call.origin }, unit: { request: deps.unit, position: { kind: "result" } } })] };
      }
      const bindings = applied.value.bindings[0];
      if (bindings == null) return unproved();
      const paid = admitBindingIdentity(bindings, account);
      if (paid !== null) return paid;
      if (bindingVectorKey(bindings) !== implementationKey) return unproved();
    }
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
  const slot: ClassDispatchSlot = { inventory, member: memberIndex, declaringInstance: instance, endpoint,
    placement: { request, signature }, scope };
  const resolved = contextual === undefined ? null : reachedSlot(deps, contextual, slot, fail);
  if (resolved !== null && resolved.kind !== "complete") return resolved;
  const actual = resolved?.value ?? null;
  if (contextual !== undefined && actual === null) return unproved();
  const implementationSlot = actual?.slot ?? slot;
  const correspondence = deps.correspond({ context: { origin: original.origin, occurrence: at, bindings: body.lexicalBindings },
    role: "method", reached: contextual?.type ?? instance, heritage: actual?.heritage ?? [], advertised: slot, implementation: implementationSlot },
    { typeWork: source.typeWork, unit: deps.unit });
  if (correspondence.kind === "refused") return correspondence;
  const retain = chargeResultEntries(account, 1);
  if (retain !== null) return retain;
  const implementationSignature = correspondence.value.implementation.signature;
  if (contextual === undefined || implementationSlot.declaringInstance === contextual.type)
    return { kind: "complete", value: { instance: correspondence.value.body, signature: implementationSignature, authored, decision } };
  return { kind: "complete", value: { instance: correspondence.value.body, signature: implementationSignature, authored, decision,
    reachedClass: contextual } };
}
