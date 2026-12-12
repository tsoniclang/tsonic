import type { CallerRefusal, DataflowAccount, DataflowResult, DataflowStop } from "../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork } from "../dataflow/index.js";
import type { UnitRequest } from "../diag/contract.js";
import { hostDiagnosticCode, resourceLimitDiagnostic, throwInvariant } from "../diag/index.js";
import type { DefId, ItemNodeRef, LocalRef, NodeId, NodeRef, SourceNodeRef, TyId } from "../ids/contract.js";
import { encodeKey } from "../ids/index.js";
import type { CallExpression, CheckedPhase, ClassDeclaration, ClassExpression, ElementAccessExpression, Expression, HirApplication, HirCallableEndpoint, HirConstructSelection, HirCoreCarrier, NewExpression, PropertyAccessExpression } from "../ir-hir/contract.js";
import type { ApplicationDecision, AppliedAccessorArm, AppliedClassBase, ClassDispatchRelation, ClassDispatchSlot, ClassHeritage, ClassHeritageRequest, ClassInterface, ClassInterfaceRequest, IteratorCallsOf, NativeMethodOf, RuleContext, RuleTable } from "../ir-infer/contract.js";
import type { ExecutionEntryPlacementAt, ExecutionDispatchAt, ExecutionDispatchSelection, SummaryKey } from "../ir-facts/contract.js";
import { admitArtifactIdentity, admitBindingIdentity, admitSummaryIdentity } from "../ir-facts/index.js";
import type { ResolvedCallee, TirBody, TirVirtualApplication, TypedPhase } from "../ir-tir/contract.js";
import type { BindingScope, BindingVector, BodyEntry, BodyInstance, ClassDispatchRole, Execution, ExecutionDispatchRole, MemberInventory, MemberKey, MemberOrigin, ReachedClass, Signature, SignatureRequest, TypeExpansionLimits } from "../ir-types/contract.js";
import { bindingVectorKey, compareAdmittedMemberKeys, executionKey, instanceKey, nativeSignatureAbiFlow, prepareClassBindings, projectBindingValues, readSignature, readType, viewTypes } from "../ir-types/index.js";
import { memberImplementation, methodBindings } from "./class-member-slot.js";
import type { CheckedSourceViews } from "./checked-inputs.js";
import type { SourceBarrier } from "./source-barrier.js";

type AccessorDispatch = { getter: ExecutionDispatchSelection | null; setter: ExecutionDispatchSelection | null };
type ResultDispatch = { done: ExecutionDispatchSelection | null; value: ExecutionDispatchSelection | null };
type IteratorDispatch = { acquire: ExecutionDispatchSelection | null; next: ExecutionDispatchSelection | null; close: ExecutionDispatchSelection | null;
  reads?: Map<number, ResultDispatch> };
type FixedDispatchRole = "method" | "code";
type DispatchOccurrence = (ExecutionDispatchSelection & { readonly role: FixedDispatchRole }) | AccessorDispatch | IteratorDispatch;
export type DispatchIndex = Map<string, Map<NodeId, DispatchOccurrence>>;
export type EntryPlacementIndex = Map<string, Execution>;

const placementKey = (caller: Execution, at: NodeRef, entry: BodyEntry): string =>
  encodeKey([executionKey(caller), at.node, instanceKey(entry.instance), entry.provided]);

export function retainEntryPlacement(account: DataflowAccount, index: EntryPlacementIndex | null, caller: Execution, at: NodeRef,
  target: Execution): DataflowResult<EntryPlacementIndex> {
  const read = chargeWork(account, 1 + at.body.length) ?? admitSummaryIdentity({ kind: "body", execution: caller }, account)
    ?? admitSummaryIdentity({ kind: "body", execution: target }, account);
  if (read !== null) return read;
  if (caller.instance.body !== at.body || target.environment === undefined)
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

const unqualifiedPlacement: ExecutionEntryPlacementAt = account => accountFailure(account) ?? { kind: "complete", value: null };

export function entryPlacementReader(index: EntryPlacementIndex | null): ExecutionEntryPlacementAt {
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
  role: ExecutionDispatchRole, target: SummaryKey, signature: ExecutionDispatchSelection["signature"],
  lexicalOwner?: ExecutionDispatchSelection["lexicalOwner"]): DataflowResult<DispatchIndex> {
  const stop = chargeWork(account, 1) ?? admitSummaryIdentity({ kind: "body", execution: dependent }, account);
  if (stop !== null) return stop;
  const site = chargeWork(account, at.body.length);
  if (site !== null) return site;
  if (dependent.instance.body !== at.body || target.kind !== "body" && (role === "code"
    || (role === "getter" || role === "setter") && target.execution.request.endpoint !== "api-body"))
    return throwInvariant({ owner: "pipeline", query: null, origin: null, message: "A dispatch retains its actual caller occurrence." });
  const key = executionKey(dependent);
  const prior = index?.get(key);
  const previous = prior?.get(at.node);
  const accessors = previous !== undefined && "getter" in previous ? previous : undefined;
  const iterators = previous !== undefined && "acquire" in previous ? previous : undefined;
  if (typeof role !== "string") {
    const read = chargeWork(account, 4);
    if (read !== null) return read;
    const { arm, member } = role;
    if (index === null || iterators?.next == null || !Number.isSafeInteger(arm) || arm < 0 || Object.is(arm, -0) || member !== "done" && member !== "value")
      return throwInvariant({ owner: "pipeline", query: null, origin: null, message: "A result getter belongs to its own reached next and result arm." });
    const existing = iterators.reads?.get(arm);
    if (existing !== undefined && existing[member] !== null)
      return throwInvariant({ owner: "pipeline", query: null, origin: null, message: "An iterator result role has one reached getter." });
    const keep = chargeResultEntries(account, 1 + Number(iterators.reads === undefined) + (existing === undefined ? 2 : 0));
    if (keep !== null) return keep;
    const row = existing ?? { done: null, value: null };
    row[member] = { target, signature };
    if (existing === undefined) (iterators.reads ??= new Map()).set(arm, row);
    return { kind: "complete", value: index };
  }
  if (previous !== undefined && (role === "method" || role === "code"
    || (role === "getter" || role === "setter" ? accessors?.[role] !== null : iterators?.[role] !== null)))
    return throwInvariant({ owner: "pipeline", query: null, origin: null, message: "A dispatch role has one actual reached execution at its occurrence." });
  const retain = chargeResultEntries(account, 2 + (index === null ? 2 : 0) + (prior === undefined ? 2 : 0)
    + (role !== "method" && role !== "code" && previous === undefined ? 1 : 0));
  if (retain !== null) return retain;
  const result = index ?? new Map<string, Map<NodeId, DispatchOccurrence>>();
  const rows = prior ?? new Map<NodeId, DispatchOccurrence>();
  if (role === "method" || role === "code") rows.set(at.node, lexicalOwner === undefined ? { target, signature, role }
    : { target, signature, role, lexicalOwner });
  else if (role === "getter" || role === "setter") {
    const arms = accessors ?? { getter: null, setter: null };
    arms[role] = { target, signature };
    if (previous === undefined) rows.set(at.node, arms);
  } else {
    const arms = iterators ?? { acquire: null, next: null, close: null };
    arms[role] = { target, signature };
    if (previous === undefined) rows.set(at.node, arms);
  }
  if (prior === undefined) result.set(key, rows);
  return { kind: "complete", value: result };
}

const noDispatch: ExecutionDispatchAt = account => accountFailure(account) ?? { kind: "complete", value: null };

export function dispatchReader(index: DispatchIndex | null): ExecutionDispatchAt {
  if (index === null) return noDispatch;
  return (account, execution, at, role) => {
    const prior = chargeWork(account, 1);
    if (prior !== null) return prior;
    const paid = chargeWork(account, 1 + at.body.length) ?? admitSummaryIdentity({ kind: "body", execution }, account);
    if (paid !== null) return paid;
    const row = execution.instance.body === at.body ? index.get(executionKey(execution))?.get(at.node) : undefined;
    if (typeof role !== "string") {
      const read = chargeWork(account, 3);
      if (read !== null) return read;
      return { kind: "complete", value: row !== undefined && "acquire" in row ? row.reads?.get(role.arm)?.[role.member] ?? null : null };
    }
    return { kind: "complete", value: row === undefined ? null
      : "target" in row ? role === row.role ? row : null : role === "method" || role === "code" ? null
      : role === "getter" || role === "setter" ? "getter" in row ? row[role] : null : "acquire" in row ? row[role] : null };
  };
}

export interface DispatchQueries {
  readonly typeExpansion: TypeExpansionLimits;
  readonly nativeMethodOf: NativeMethodOf;
  readonly iteratorCallsOf: IteratorCallsOf;
  readonly readyBodyOf: (instance: BodyInstance) => TirBody | null;
  readonly membersOf: (type: TyId) => DataflowResult<MemberInventory>;
  readonly heritageOf: (request: ClassHeritageRequest) => DataflowResult<ClassHeritage>;
  readonly classInterfaceOf: (request: ClassInterfaceRequest) => DataflowResult<ClassInterface>;
  readonly signatureOf: (request: SignatureRequest) => { readonly kind: "complete"; readonly value: Signature } | CallerRefusal;
}

export interface DispatchDeps {
  readonly account: DataflowAccount;
  readonly source: SourceBarrier;
  readonly sources: CheckedSourceViews;
  readonly readDeclared: (request: SignatureRequest) => Signature | null;
  readonly memberInventory: (node: NodeId) => MemberInventory | null;
  readonly receiverCallAt: (at: NodeRef, callee: ResolvedCallee, producer: CallExpression<TypedPhase>) => SummaryKey | null;
  readonly correspond: RuleTable<never>["correspondImplementation"];
  readonly unit: UnitRequest;
  readonly queries: DispatchQueries;
}

export interface ReachedDispatch {
  readonly instance: BodyInstance;
  readonly signature: Signature;
  readonly reachedClass?: ReachedClass;
}

type SlotDispatch = ReachedDispatch | {
  readonly request: SignatureRequest;
  readonly signature: Signature;
  readonly scope: BindingScope;
  readonly site: SourceNodeRef;
  readonly checked: HirCoreCarrier;
};

type VirtualDispatch = SlotDispatch & {
  readonly authored: HirApplication;
  readonly decision: ApplicationDecision;
};

function literalDispatch(deps: DispatchDeps, body: TirBody, receiver: Extract<Expression<CheckedPhase>, { kind: "Identifier" }>,
  typedReceiver: Extract<Expression<TypedPhase>, { kind: "Identifier" }>, endpoint: HirCallableEndpoint,
  signature: Signature, crossed: () => never): DataflowResult<ReachedDispatch | null> {
  const { account, sources, source, queries } = deps;
  return localDispatchValue(sources, account, queries.readyBodyOf, body, receiver, typedReceiver, "literal", null, crossed,
    (_body, original, typed, _view, initializer) => {
      if (original.kind !== "ObjectLiteralExpression" || typed.kind !== "ObjectLiteralExpression") return { kind: "complete", value: null };
      const open = chargeWork(account, 3);
      if (open !== null) return open;
      const payload = typed.tsonic;
      if (payload.role !== "value" || payload.construction.kind !== "decided") return { kind: "complete", value: null };
      const type = payload.construction.decision.decision.result;
      const properties = original.properties.nodes;
      for (let position = 0; position < properties.length; ++position) {
        const row = chargeWork(account, 1);
        if (row !== null) return row;
        const property = properties[position];
        if (property?.kind !== "MethodDeclaration") continue;
        const method = property.tsonic;
        const child = method.body;
        const checked = method.objectMember;
        if (child === null) continue;
        if (checked?.kind !== "available") continue;
        const contracts = checked.value;
        for (let ordinal = 0; ordinal < contracts.length; ++ordinal) {
          const admission = chargeWork(account, 1);
          if (admission !== null) return admission;
          const contract = contracts[ordinal];
          if (contract?.kind !== "declared") continue;
          const key = chargeWork(account, contract.declaration.length + endpoint.declaration.length);
          if (key !== null) return key;
          if (contract.declaration !== endpoint.declaration) continue;
          const setup = chargeWork(account, 4 + child.length + initializer.body.length)
            ?? admitArtifactIdentity(initializer.bindings, account) ?? chargeResultEntries(account, 2);
          if (setup !== null) return setup;
          const instance = { body: child, bindings: initializer.bindings };
          const implementation = queries.readyBodyOf(instance);
          const selected = implementation?.receiver;
          if (implementation === null || implementation.owner !== method.definition || selected?.role !== "object-method"
            || selected.literal.body !== initializer.body || selected.literal.node !== original.id
            || selected.member !== endpoint.declaration || selected.storage !== type) return crossed();
          const placed = readSignature(source.types, implementation.signature);
          const fits = nativeSignatureAbiFlow(viewTypes(source.types), placed, signature, work => chargeWork(account, work));
          return fits === true ? { kind: "complete", value: { instance, signature: placed } }
            : fits === false ? { kind: "complete", value: null } : fits;
        }
      }
      return { kind: "complete", value: null };
    });
}

const sameEndpoint = (left: HirCallableEndpoint, right: HirCallableEndpoint): boolean =>
  left.role === right.role && left.signature === right.signature && left.declaration === right.declaration && left.body === right.body;

function capturedAllocation(node: NewExpression<CheckedPhase>): HirConstructSelection | null {
  const fact = node.tsonic.application;
  return fact.kind === "available" && fact.value.kind === "construct" ? fact.value.selection : null;
}

interface AllocatedReceiver {
  readonly targetClass: ItemNodeRef;
  readonly instance: TyId;
}

function placedAllocation(account: DataflowAccount, original: NewExpression<CheckedPhase>, typed: NewExpression<TypedPhase>):
  DataflowResult<AllocatedReceiver | null> {
  const reached = capturedAllocation(original);
  if (reached === null) return { kind: "complete", value: null };
  const owner = reached.targetClass.owner;
  const phase = typed.tsonic;
  if (!("classConstruction" in phase)) return { kind: "complete", value: null };
  const { decision, receiver } = phase.classConstruction;
  if (decision.execution.kind !== "allocation") return { kind: "complete", value: null };
  const selected = decision.selection;
  const targetClass = selected.targetClass;
  const admission = chargeWork(account, 5 + owner.length + targetClass.owner.length + receiver.declaration.owner.length
    + reached.originalOwner.owner.length + selected.originalOwner.owner.length);
  if (admission !== null) return admission;
  if (targetClass.owner !== owner || targetClass.node !== reached.targetClass.node
    || receiver.declaration.owner !== owner || receiver.declaration.node !== reached.targetClass.node
    || selected.originalOwner.owner !== reached.originalOwner.owner || selected.originalOwner.node !== reached.originalOwner.node
    || selected.originalSignature !== reached.originalSignature || selected.instance !== reached.instance
    || phase.type !== decision.target.receiver || receiver.storage !== decision.target.receiver) return { kind: "complete", value: null };
  return { kind: "complete", value: { targetClass: reached.targetClass, instance: decision.target.receiver } };
}

function returnedAllocation(deps: DispatchDeps, at: NodeRef, producer: CallExpression<TypedPhase>):
  DataflowResult<HirConstructSelection | null> {
  const { account, source } = deps;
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
  const target = deps.receiverCallAt(at, callee, producer);
  const stopped = accountFailure(account);
  if (stopped !== null) return stopped;
  if (target?.kind !== "body") return { kind: "complete", value: null };
  return returnedBodyAllocation(deps, target, callee.decision.api.declaration, () => {
    const result = readSignature(source.types, callee.decision.completion.signature).result;
    return phase.type === result ? result : null;
  });
}

export function returnedBodyAllocation(deps: DispatchDeps, target: Extract<SummaryKey, { readonly kind: "body" }>,
  definition: DefId, resultOf: () => TyId | null): DataflowResult<HirConstructSelection | null> {
  return withReturnedExpression(deps.account, deps.sources, target, definition, "construction", value => {
    const allocated = value.kind === "NewExpression" ? capturedAllocation(value) : null;
    return { kind: "complete", value: allocated !== null && allocated.instance === resultOf() ? allocated : null };
  });
}

export function withReturnedExpression<Value>(account: DataflowAccount, sources: CheckedSourceViews,
  target: Extract<SummaryKey, { readonly kind: "body" }>, definition: DefId, selected: "construction" | "code",
  finish: (value: Expression<CheckedPhase>, statement: NodeId) => DataflowResult<Value | null>): DataflowResult<Value | null> {
  const body = target.execution.instance.body;
  const entered = chargeWork(account, 3 + body.length);
  if (entered !== null) return entered;
  const checked = sources.bodies.get(body);
  if (checked === undefined) return { kind: "complete", value: null };
  const { root, owner } = checked;
  if (root.kind !== "Block" || owner !== definition || checked.body !== body
    || checked.suspension !== null) return { kind: "complete", value: null };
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
  if (selected === "construction" ? value.kind !== "NewExpression"
    : value.kind !== "ArrowFunction" && value.kind !== "FunctionExpression" && value.kind !== "Identifier")
    return { kind: "complete", value: null };
  const read = chargeWork(account, 3 + body.length);
  if (read !== null) return read;
  if (sources.nodeOf({ kind: "body", value: { body, node: value.id } }) !== value) return { kind: "complete", value: null };
  return finish(value, actual.id);
}

function reachedSlot(deps: DispatchDeps, reached: ReachedClass, advertised: ClassDispatchSlot, role: ClassDispatchRole,
  relation: ClassDispatchRelation["kind"], invalid: (message: string) => never):
  DataflowResult<{ readonly slot: ClassDispatchSlot; readonly relation: ClassDispatchRelation } | null> {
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
  if (member?.kind !== (role === "method" ? "method" : "accessor") || member.optional) return missing;
  const actual = memberImplementation(sources, member, role, admit, invalid);
  if (actual.kind !== "complete") return actual;
  const implementation = actual.value;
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
  let implemented: Extract<ClassInterface, { readonly kind: "interface" }> | null = null;
  for (;;) {
    const row = admit(1, 1);
    if (row !== null) return row;
    const term = readType(source.types, current.type);
    if (visited.has(current.type) || term.kind !== "declared" || term.facet !== "instance" || term.extent !== null) return missing;
    visited.add(current.type);
    const identity = admit(term.definition.length);
    if (identity !== null) return identity;
    if (term.definition === implementation.owner) applied = current;
    if (relation === "interface") {
      if (implemented === null) {
        const qualifies = admitBindingIdentity(current.bindings, account) ?? admit(1, 1);
        if (qualifies !== null) return qualifies;
        const selected = queries.classInterfaceOf({ declaration: term.definition, instance: current.type,
          bindings: current.bindings, destination: advertised.inventory.receiver });
        if (selected.kind !== "complete") return selected;
        if (selected.value.kind === "unavailable") return missing;
        if (selected.value.kind === "interface") implemented = selected.value;
      }
      if (implemented !== null && applied !== null) break;
    } else {
      seenAdvertised ||= current.type === advertised.declaringInstance;
      if (seenAdvertised && applied !== null) break;
    }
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
  const exact = methodBindings(applied.bindings, request.bindings.bindings.methodBindings, scope, admit);
  if (exact.kind !== "complete") return exact;
  if (exact.value === null) return missing;
  const reserve = admit(1 + implementation.endpoint.declaration.length, 6) ?? admitBindingIdentity(exact.value, account);
  if (reserve !== null) return reserve;
  const placed: SignatureRequest = { definition: implementation.endpoint.declaration, endpoint: implementation.endpoint.role,
    ordinal: implementation.ordinal, bindings: { kind: "instantiated", bindings: exact.value } };
  const signature = queries.signatureOf(placed);
  if (signature.kind !== "complete") return signature;
  return { kind: "complete", value: { relation: implemented === null ? { kind: "class", heritage }
    : { kind: "interface", heritage, selection: implemented }, slot: { inventory, member: slotIndex, declaringInstance: applied.type,
    endpoint: implementation.endpoint, placement: { request: placed, signature: signature.value }, scope } } };
}

function openMemberSlot(account: DataflowAccount, slot: MemberInventory["members"][number],
  endpoint: HirCallableEndpoint, role: ClassDispatchRole, crossed: () => never, unproved: () => DataflowStop): DataflowStop | null {
  if (slot.kind !== (role === "method" ? "method" : "accessor") || slot.optional) return unproved();
  return requireMemberOrigin(account, role === "setter" ? slot.writeOrigins : slot.readOrigins, endpoint, crossed);
}

function requireMemberOrigin(account: DataflowAccount, origins: readonly MemberOrigin[], endpoint: HirCallableEndpoint,
  crossed: () => never): DataflowStop | null {
  for (let position = 0; position < origins.length; position += 1) {
    const paid = chargeWork(account, 1);
    if (paid !== null) return paid;
    const origin = origins[position];
    if (origin?.kind !== "declared") continue;
    const names = chargeWork(account, origin.declaration.length + endpoint.declaration.length);
    if (names !== null) return names;
    if (origin.declaration === endpoint.declaration) return null;
  }
  return crossed();
}

type CheckedClass = ClassDeclaration<CheckedPhase> | ClassExpression<CheckedPhase>;
type ReceiverContext = ReachedClass | LocalRef | undefined;

function withClassSlotOwner<Value>(deps: DispatchDeps, body: TirBody, instance: TyId, klass: CheckedClass, contextual: ReceiverContext,
  declaringOwner: DefId, implementationBindings: BindingVector, fail: (message: string) => never, unproved: () => DataflowStop,
  finish: (declaringClass: CheckedClass, declaringInstance: TyId, reachedClass: ReceiverContext) => DataflowResult<Value>): DataflowResult<Value> {
  const { account, source, sources } = deps;
  const owner = klass.tsonic.definition;
  if (declaringOwner === owner) return finish(klass, instance, contextual);
  const read = (work = 1) => chargeWork(account, work);
  const lexical = read(4 + declaringOwner.length);
  if (lexical !== null) return lexical;
  const applied = implementationBindings.selfBindings;
  const self = applied[0];
  if (applied.length !== 1 || self?.kind !== "bound" || self.owner !== declaringOwner) return unproved();
  const bound = readType(source.types, self.type);
  if (bound.kind !== "declared" || bound.facet !== "instance" || bound.definition !== declaringOwner || bound.extent !== null)
    return unproved();
  const declaration = sources.declarationSourceOf(declaringOwner);
  const parent = declaration === null ? null : sources.nodeOf(declaration);
  if (parent?.kind !== "ClassDeclaration" && parent?.kind !== "ClassExpression" || parent.tsonic.definition !== declaringOwner)
    return unproved();
  if (contextual === undefined) {
    const physical = read(2 + owner.length) ?? chargeResultEntries(account, 2);
    if (physical !== null) return physical;
    const actual = readType(source.types, instance);
    if (actual.kind !== "declared" || actual.facet !== "instance" || actual.definition !== owner || actual.extent !== null)
      return unproved();
    const scopeOf = (definition: DefId) => source.descriptions.get(definition)?.generics
      ?? fail("A reached class scope must belong to its actual qualified declaration.");
    const bindings = prepareClassBindings(body.lexicalBindings, scopeOf,
      (work, records = 0) => read(work) ?? (records === 0 ? null : chargeResultEntries(account, records)), fail)(instance, owner, actual.arguments);
    if ("kind" in bindings) return bindings;
    contextual = { type: instance, bindings };
  }
  return finish(parent, self.type, contextual);
}

export function resolveVirtualDispatch(deps: DispatchDeps, execution: Execution, body: TirBody, at: NodeRef, call: CallExpression<TypedPhase>,
  application: TirVirtualApplication, formalClassOf: (local: LocalRef) => ReachedClass | null): DataflowResult<VirtualDispatch> {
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
  const appliedCandidate = (bindings: BindingVector): DataflowResult<BindingVector> => {
    const setup = chargeResultEntries(account, 4);
    if (setup !== null) return setup;
    const applied = projectBindingValues(source.types, { types: [], signatures: [], bindings: [bindings] },
      body.lexicalBindings, deps.queries.typeExpansion, { work: read, retain: count => chargeResultEntries(account, count) });
    if (applied.kind !== "complete") {
      if (applied.kind !== "resource-limit" || applied.dimension === "work" || applied.dimension === "state"
        || applied.dimension === "result-entries") return applied;
      return { kind: "refused", diagnostics: [resourceLimitDiagnostic({ owner: "pipeline", limit: applied.dimension,
        maximum: applied.maximum, site: { kind: "source", origin: call.origin }, unit: { request: deps.unit, position: { kind: "result" } } })] };
    }
    const result = applied.value.bindings[0];
    return result == null ? unproved() : { kind: "complete", value: result };
  };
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
  const receiver = access.expression;
  const typedReceiver = typedAccess.expression;
  if (receiver.id !== receiverNode || typedReceiver.id !== receiver.id
    || sources.nodeOf({ kind: "body", value: { body: caller, node: access.id } }) !== access
    || sources.nodeOf({ kind: "body", value: { body: caller, node: receiver.id } }) !== receiver)
    return crossed();
  const { carrier, decision } = callee;
  if (decision.api.role === "api-signature" && decision.api.body === null) {
    const qualified = read(3 + decision.api.declaration.length);
    if (qualified !== null) return qualified;
    if (receiver.kind !== "Identifier" || typedReceiver.kind !== "Identifier" || receiver.tsonic.role !== "value"
      || typedReceiver.tsonic.role !== "value") return unproved();
    const checkedLocal = receiver.tsonic.resolution;
    const typedLocal = typedReceiver.tsonic.resolution;
    if (checkedLocal.kind !== "local" || typedLocal.kind !== "local" || typedLocal.local.body !== caller
      || checkedLocal.local.body !== typedLocal.local.body || checkedLocal.local.local !== typedLocal.local.local
      || typedReceiver.tsonic.type !== carrier) return crossed();
    const reached = formalClassOf(typedLocal.local);
    const endpoint = decision.api;
    const typedMember = typedAccess.tsonic;
    const checkedMember = access.tsonic;
    if (typedMember.role !== "value" || checkedMember.role !== "value" || typedMember.selection.kind !== "decided"
      || checkedMember.origins.kind !== "available" || authored.candidates.kind !== "available") return crossed();
    const member = typedMember.selection.decision.decision;
    const list = sources.bodies.get(caller)?.candidateLists[authored.candidates.value];
    const candidate = list?.id === authored.candidates.value ? list.candidates[decision.candidate] : undefined;
    if (member.location.kind !== "method" || member.location.call.body !== caller || member.location.call.node !== occurrence
      || member.primary !== endpoint.declaration || candidate?.ordinal !== decision.candidate
      || candidate.declaration !== decision.advertised.declaration || candidate.appliedSignature.kind !== "available")
      return crossed();
    const methodSource = sources.declarationSourceOf(endpoint.declaration);
    const method = methodSource === null ? null : sources.nodeOf(methodSource);
    if (method?.kind !== "MethodSignature" || method.tsonic.definition !== endpoint.declaration || method.tsonic.parent === null)
      return unproved();
    const owner = method.tsonic.parent;
    const site = read(2 + owner.length);
    if (site !== null) return site;
    const ownerSource = sources.declarationSourceOf(owner);
    const declaration = ownerSource === null ? null : sources.nodeOf(ownerSource);
    if (declaration?.kind !== "InterfaceDeclaration" || declaration.tsonic.definition !== owner
      || method.parent !== declaration.id || declaration.origin.module !== method.origin.module) return unproved();
    const bindings = decision.implementationBindings;
    const self = bindings.selfBindings.at(-1);
    if (self?.kind !== "bound" || self.owner !== owner) return unproved();
    const scope = source.descriptions.get(endpoint.declaration)?.generics;
    if (scope === undefined) return crossed();
    let ordinal = 0;
    let present = false;
    for (let index = 0; index < method.tsonic.signatures.length; index += 1) {
      const paid = read();
      if (paid !== null) return paid;
      const candidate = method.tsonic.signatures[index];
      if (candidate === undefined) return fail("The checked interface method endpoint inventory must be dense.");
      if (candidate.role !== endpoint.role) continue;
      if (sameEndpoint(endpoint, candidate)) { present = true; break; }
      ordinal += 1;
    }
    if (!present) return crossed();
    const requestCost = read(2 + endpoint.declaration.length) ?? admitBindingIdentity(bindings, account) ?? chargeResultEntries(account, 4);
    if (requestCost !== null) return requestCost;
    const request: SignatureRequest = { definition: endpoint.declaration, endpoint: endpoint.role, ordinal,
      bindings: { kind: "instantiated", bindings } };
    const signature = deps.readDeclared(request);
    if (signature === null || signature.id !== decision.completion.signature) return unproved();
    const lookup = reached === null ? read(5) : null;
    if (lookup !== null) return lookup;
    const incoming = reached === null ? body.locals[typedLocal.local.local] : undefined;
    if (incoming?.role === "binding") {
      if (method.postfixToken !== null) return unproved();
      const open = requireMemberOrigin(account, checkedMember.origins.value, endpoint, crossed);
      if (open !== null) return open;
      const selected = literalDispatch(deps, body, receiver, typedReceiver, endpoint, signature, crossed);
      if (selected.kind !== "complete") return selected;
      if (selected.value === null) return unproved();
      const keep = chargeResultEntries(account, 1);
      return keep ?? { kind: "complete", value: { ...selected.value, authored, decision } };
    }
    const inventory = deps.memberInventory(access.id);
    if (inventory?.receiver !== carrier || inventory.completeness.kind !== "complete") return unproved();
    let memberIndex = 0;
    for (; memberIndex < inventory.members.length; memberIndex += 1) {
      const paid = read();
      if (paid !== null) return paid;
      const row = inventory.members[memberIndex];
      if (row === undefined) return fail("Ready interface inventory rows must be dense.");
      let stopped: DataflowStop | null = null;
      const order = compareAdmittedMemberKeys(member.key, row.key, work => (stopped ??= read(work)) === null);
      if (stopped !== null) return stopped;
      if (order === 0) break;
    }
    if (memberIndex === inventory.members.length) return crossed();
    if (reached === null) {
      const slot = inventory.members[memberIndex];
      if (incoming?.role !== "parameter" || incoming.storage !== carrier || methodSource === null
        || slot?.kind !== "method" || slot.optional) return unproved();
      const candidateRead = read(4 + owner.length);
      if (candidateRead !== null) return candidateRead;
      const selected = candidate.bindings;
      if (selected.kind !== "available") return unproved();
      let selectedSelf = selected.value.selfBindings.at(-1);
      if (selectedSelf?.kind !== "bound" || selectedSelf.owner !== owner) return unproved();
      if (selectedSelf.type !== self.type) {
        const applied = appliedCandidate(selected.value);
        if (applied.kind !== "complete") return applied;
        selectedSelf = applied.value.selfBindings.at(-1);
        if (selectedSelf?.kind !== "bound" || selectedSelf.owner !== owner || selectedSelf.type !== self.type) return unproved();
      }
      const open = openMemberSlot(account, slot, endpoint, "method", crossed, unproved);
      if (open !== null) return open;
      const keep = chargeResultEntries(account, 1);
      return keep ?? { kind: "complete", value: { request, signature, scope, site: methodSource, checked: method.tsonic, authored, decision } };
    }
    const slotCost = chargeResultEntries(account, 3);
    if (slotCost !== null) return slotCost;
    return withReachedSlot<VirtualDispatch>(deps, { origin: original.origin, occurrence: at, bindings: body.lexicalBindings },
      { inventory, member: memberIndex, declaringInstance: self.type, endpoint, placement: { request, signature }, scope },
      "method", "interface", reached, fail, unproved, (instance, signature, receiver) =>
        ({ kind: "complete", value: receiver === undefined ? { instance, signature, authored, decision }
          : { instance, signature, authored, decision, reachedClass: receiver } }));
  }
  return withClassDispatchReceiver<VirtualDispatch, LocalRef>(deps, execution, body, carrier, receiver, typedReceiver,
    local => formalClassOf(local) ?? local, crossed, unproved,
    (instance, klass, contextual) => {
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
      let nativePlacement: ReturnType<NativeMethodOf> = null;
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
          const requestRead = read(1 + at.body.length);
          if (requestRead !== null) return requestRead;
          nativePlacement = deps.queries.nativeMethodOf(at);
          if (nativePlacement !== null) {
            const request = nativePlacement.request;
            if (request?.bindings.kind !== "instantiated" || request.definition !== api.declaration || request.endpoint !== api.role
              || nativePlacement.signature.id !== decision.completion.signature) return unproved();
            const actual = request.bindings.bindings;
            if (actual !== implementationBindings) {
              const admitted = admitBindingIdentity(actual, account);
              if (admitted !== null) return admitted;
              if (bindingVectorKey(actual) !== implementationKey) return unproved();
            }
          } else {
            const applied = appliedCandidate(boundCandidate);
            if (applied.kind !== "complete") return applied;
            const bindings = applied.value;
            const paid = admitBindingIdentity(bindings, account);
            if (paid !== null) return paid;
            if (bindingVectorKey(bindings) !== implementationKey) return unproved();
          }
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
      const declaringOwner = checkedMethod.parent;
      if (checkedMethod.definition !== api.declaration || declaringOwner === null
        || implementation?.owner !== api.declaration || implementation.root !== method.body) return unproved();
      return withClassSlotOwner<VirtualDispatch>(deps, body, instance, klass, contextual, declaringOwner, implementationBindings, fail, unproved,
        (declaringClass, declaringInstance, reachedClass) => {
          if (method.parent !== declaringClass.id || method.origin.module !== declaringClass.origin.module) return unproved();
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
          if (nativePlacement !== null && (nativePlacement.request?.ordinal !== ordinal || nativePlacement.signature !== signature)) return unproved();
          if (reachedClass !== undefined && "local" in reachedClass) {
            const incoming = reachedClass;
            const incomingRead = read(3 + incoming.body.length);
            if (incomingRead !== null) return incomingRead;
            if (incoming.body !== body.body || body.locals[incoming.local]?.role !== "parameter" || methodRef === null) return unproved();
            const offered = members[memberIndex];
            if (offered === undefined) return crossed();
            const open = openMemberSlot(account, offered, endpoint, "method", crossed, unproved);
            return open ?? { kind: "complete", value: { request, signature, scope, site: methodRef, checked: checkedMethod, authored, decision } };
          }
          const slot: ClassDispatchSlot = { inventory, member: memberIndex, declaringInstance, endpoint,
            placement: { request, signature }, scope };
          return withReachedSlot<VirtualDispatch>(deps, { origin: original.origin, occurrence: at, bindings: body.lexicalBindings },
            slot, "method", "class", reachedClass, fail, unproved, (instance, signature, reachedClass) =>
              { return { kind: "complete", value: reachedClass === undefined ? { instance, signature, authored, decision }
                : { instance, signature, authored, decision, reachedClass } }; });
        });
    });
}

export function withReachedSlot<Value>(deps: DispatchDeps, context: RuleContext, slot: ClassDispatchSlot, role: ClassDispatchRole,
  relation: ClassDispatchRelation["kind"],
  contextual: ReachedClass | undefined, invalid: (message: string) => never, unproved: () => DataflowStop,
  complete: (instance: BodyInstance, signature: Signature, reachedClass: ReachedClass | undefined) => DataflowResult<Value>): DataflowResult<Value> {
  if (relation === "interface" && contextual === undefined) return unproved();
  const resolved = contextual === undefined ? null : reachedSlot(deps, contextual, slot, role, relation, invalid);
  if (resolved !== null && resolved.kind !== "complete") return resolved;
  const actual = resolved?.value ?? null;
  if (contextual !== undefined && actual === null) return unproved();
  const implementation = actual?.slot ?? slot;
  const correspondence = deps.correspond({ context, role, reached: contextual?.type ?? slot.inventory.receiver,
    relation: actual?.relation ?? { kind: "class", heritage: [] }, advertised: slot, implementation },
    { typeWork: deps.source.typeWork, unit: deps.unit });
  if (correspondence.kind === "refused") return correspondence;
  if (relation === "interface") {
    const body = correspondence.value.body.body;
    const qualified = chargeWork(deps.account, 1 + body.length);
    if (qualified !== null) return qualified;
    const target = deps.sources.bodies.get(body);
    if (target === undefined) return invalid("A reached interface implementation needs its actual checked body.");
    for (let index = 0; index < target.captures.length; index += 1) {
      const read = chargeWork(deps.account, 1);
      if (read !== null) return read;
      const capture = target.captures[index];
      if (capture === undefined) return invalid("A reached interface implementation has dense checked captures.");
      if (capture.body === context.occurrence.body) return unproved();
    }
  }
  const retain = chargeResultEntries(deps.account, 1);
  if (retain !== null) return retain;
  return complete(correspondence.value.body, correspondence.value.implementation.signature,
    implementation.declaringInstance === contextual?.type ? undefined : contextual);
}

export function resolveAccessorDispatch(deps: DispatchDeps, execution: Execution, body: TirBody, at: NodeRef,
  node: PropertyAccessExpression<TypedPhase> | ElementAccessExpression<TypedPhase>,
  original: PropertyAccessExpression<CheckedPhase> | ElementAccessExpression<CheckedPhase>,
  role: "getter" | "setter", key: MemberKey, proof: AppliedAccessorArm, inventory: MemberInventory,
  formalClassOf: (local: LocalRef) => ReachedClass | null): DataflowResult<SlotDispatch> {
  const { account, sources, source } = deps;
  const read = (work = 1) => chargeWork(account, work);
  const fail = (message: string): never => throwInvariant({ owner: "pipeline", query: null, origin: original.origin, message });
  const crossed = () => fail("An accessor dispatch must retain its actual checked member, receiver and implementation role.");
  const unproved = (): DataflowStop => {
    const paid = read() ?? chargeResultEntries(account, 9);
    if (paid !== null) return paid;
    const code = hostDiagnosticCode("TSONIC_NO_APPLICABLE_NATIVE_CANDIDATE");
    return { kind: "refused", diagnostics: [{
      code: { kind: "host", name: code, rendered: code }, severity: "error", site: { kind: "source", origin: original.origin },
      source: "pipeline", evidence: [], message: "The selected accessor has no verified implementation for its actual receiver.",
      arguments: [], related: [], fix: null,
    }] };
  };
  const ingress = read(2 + at.body.length);
  if (ingress !== null) return ingress;
  if (at.body !== body.body || original.id !== at.node || node.id !== at.node || node.kind !== original.kind || original.questionDotToken !== null
    || sources.nodeOf({ kind: "body", value: at }) !== original || node.expression.id !== original.expression.id
    || proof.receiver !== inventory.receiver || inventory.completeness.kind !== "complete")
    return crossed();
  return withClassDispatchReceiver<SlotDispatch, LocalRef>(deps, execution, body, proof.receiver, original.expression, node.expression,
    local => formalClassOf(local) ?? local, crossed, unproved,
    (instance, klass, contextual) => {
      const { qualified, signatureId } = proof;
      const { endpoint, request } = qualified;
      const owner = klass.tsonic.definition;
      const admission = read(4 + endpoint.declaration.length + owner.length + (endpoint.body?.length ?? 0));
      if (admission !== null) return admission;
      const reference = sources.declarationSourceOf(endpoint.declaration);
      const selected = reference === null ? null : sources.nodeOf(reference);
      if (selected?.kind !== (role === "getter" ? "GetAccessor" : "SetAccessor") || endpoint.role !== "api-body"
        || endpoint.body === null || request.definition !== endpoint.declaration || request.endpoint !== endpoint.role || request.ordinal !== 0
        || selected.tsonic.definition !== endpoint.declaration || selected.tsonic.parent === null || reference === null
        || request.bindings.kind !== "instantiated"
        || selected.body === null || sources.bodies.get(endpoint.body)?.root !== selected.body)
        return unproved();
      const scope = source.descriptions.get(endpoint.declaration)?.generics;
      if (scope === undefined) return crossed();
      const placed = deps.queries.signatureOf(request);
      if (placed.kind !== "complete") return placed;
      const signature = placed.value;
      if (signature.id !== signatureId || signature.declaration !== endpoint.declaration) return crossed();
      let member = 0;
      for (; member < inventory.members.length; ++member) {
        const paid = read();
        if (paid !== null) return paid;
        const row = inventory.members[member];
        if (row === undefined) return crossed();
        let stop: DataflowStop | null = null;
        const order = compareAdmittedMemberKeys(key, row.key, work => (stop ??= read(work)) === null);
        if (stop !== null) return stop;
        if (order === 0) break;
      }
      if (member === inventory.members.length) return crossed();
      const reserve = chargeResultEntries(account, 4);
      if (reserve !== null) return reserve;
      return withClassSlotOwner<SlotDispatch>(deps, body, instance, klass, contextual, selected.tsonic.parent, request.bindings.bindings,
        fail, unproved, (declaringClass, declaringInstance, reached) => {
          if (selected.parent !== declaringClass.id || selected.origin.module !== declaringClass.origin.module) return crossed();
          if (reached !== undefined && "local" in reached) {
            const paid = read(3 + reached.body.length);
            if (paid !== null) return paid;
            if (reached.body !== body.body || body.locals[reached.local]?.role !== "parameter") return unproved();
            const offered = inventory.members[member];
            if (offered === undefined) return crossed();
            const open = openMemberSlot(account, offered, endpoint, role, crossed, unproved);
            return open ?? { kind: "complete", value: { request, signature, scope, site: reference, checked: selected.tsonic } };
          }
          return withReachedSlot<ReachedDispatch>(deps, { origin: original.origin, occurrence: at, bindings: body.lexicalBindings },
            { inventory, member, declaringInstance, endpoint, placement: { request, signature }, scope },
            role, "class", reached, fail, unproved, (instance, signature, reachedClass) =>
              ({ kind: "complete", value: reachedClass === undefined ? { instance, signature } : { instance, signature, reachedClass } }));
        });
    });
}

type LocalReceiver<Open extends LocalRef = never> = AllocatedReceiver & { readonly contextual?: ReachedClass | Open };

function reachedView<Open extends LocalRef = never>(source: SourceBarrier, sources: CheckedSourceViews, account: DataflowAccount,
  instance: TyId, contextual: ReachedClass | Open, crossed: () => never): DataflowResult<LocalReceiver<Open>> {
  const read = chargeWork(account, 2);
  if (read !== null) return read;
  const term = readType(source.types, instance);
  if (term.kind !== "declared" || term.facet !== "instance" || term.extent !== null) return crossed();
  const identity = chargeWork(account, 1 + term.definition.length);
  if (identity !== null) return identity;
  const item = sources.declarationSourceOf(term.definition);
  if (item?.kind !== "item" || item.value.owner !== term.definition) return crossed();
  const retained = chargeResultEntries(account, 1);
  return retained ?? { kind: "complete", value: { instance, targetClass: item.value, contextual } };
}

export function localDispatchValue<Value>(sources: CheckedSourceViews, account: DataflowAccount,
  readyBodyOf: DispatchQueries["readyBodyOf"], body: TirBody, receiver: Extract<Expression<CheckedPhase>, { kind: "Identifier" }>,
  typedReceiver: Extract<Expression<TypedPhase>, { kind: "Identifier" }>, family: "class" | "code" | "literal",
  formalOf: ((local: LocalRef, view: TyId) => DataflowResult<Value | null>) | null, crossed: () => never,
  finish: (body: TirBody, original: Expression<CheckedPhase>, value: Expression<TypedPhase>, view: TyId | null,
    initializer: TirBody, declaration: NodeId) =>
    DataflowResult<Value | null>): DataflowResult<Value | null> {
  const read = (work: number) => chargeWork(account, work);
  let view: TyId | null = null;
  let aliases = 0;
  for (;;) {
    const localRead = read(7);
    if (localRead !== null) return localRead;
    if (receiver.tsonic.role !== "value" || typedReceiver.tsonic.role !== "value") return { kind: "complete", value: null };
    const reference = receiver.tsonic.resolution;
    const actual = typedReceiver.tsonic.resolution;
    if (reference.kind !== "local" || actual.kind !== "local") return { kind: "complete", value: null };
    const caller = reference.local.body;
    if (actual.local.body !== caller || reference.local.local !== actual.local.local) return crossed();
    if (caller !== body.body) {
      const outer = read(2 + caller.length) ?? admitArtifactIdentity(body.bindings, account);
      if (outer !== null) return outer;
      const captures = sources.bodies.get(body.body)?.captures;
      if (captures === undefined || captures.length !== body.captures.length) return crossed();
      let captured = false;
      for (let index = 0; index < captures.length; index += 1) {
        const row = read(2);
        if (row !== null) return row;
        const expected = captures[index];
        if (expected?.body !== caller || expected.local !== reference.local.local) continue;
        const retained = body.captures[index]?.local;
        if (retained?.body !== caller || retained.local !== expected.local) return crossed();
        captured = true;
        break;
      }
      if (!captured) return crossed();
      const parent = readyBodyOf({ body: caller, bindings: body.bindings });
      if (parent === null) return { kind: "complete", value: null };
      body = parent;
      aliases = 0;
      formalOf = null;
    }
    const local = body.locals[actual.local.local];
    const originalLocal = sources.bodies.get(caller)?.locals[reference.local.local];
    if (local === undefined || originalLocal === undefined || local.id !== actual.local.local || originalLocal.id !== local.id
      || local.mutable !== originalLocal.mutable || local.role !== originalLocal.role) return crossed();
    if (originalLocal.role === "parameter" && formalOf !== null)
      return formalOf(actual.local, view ?? typedReceiver.tsonic.type);
    if (originalLocal.mutable || originalLocal.role !== "binding") return { kind: "complete", value: null };
    const site = local.declaration;
    const originalSite = originalLocal.declaration;
    const paid = read(4 + (site.kind === "item" ? site.value.owner.length : site.value.body.length)
      + (originalSite.kind === "item" ? originalSite.value.owner.length : originalSite.value.body.length));
    if (paid !== null) return paid;
    if (site.kind === "item" ? originalSite.kind !== "item" || site.value.owner !== originalSite.value.owner
      : originalSite.kind !== "body" || site.value.body !== originalSite.value.body) return crossed();
    if (site.value.node !== originalSite.value.node) return crossed();
    const declared = sources.nodeOf(originalSite);
    if (declared?.kind !== "VariableDeclaration" || !("initializer" in declared.tsonic)) return { kind: "complete", value: null };
    const initializer = declared.tsonic.initializer;
    const root = declared.initializer;
    if (initializer === null || root === null || root.kind !== "Identifier" && (family === "class" ? root.kind !== "NewExpression"
      : family === "literal" ? root.kind !== "ObjectLiteralExpression"
      : root.kind !== "ArrowFunction" && root.kind !== "FunctionExpression" && root.kind !== "CallExpression")) return { kind: "complete", value: null };
    const rootWork = read(3 + initializer.length) ?? admitArtifactIdentity(body.bindings, account);
    if (rootWork !== null) return rootWork;
    const checked = sources.bodies.get(initializer);
    const typed = readyBodyOf({ body: initializer, bindings: body.bindings });
    if (checked?.root !== root || typed === null || typed.root.id !== root.id) return { kind: "complete", value: null };
    const value = typed.root;
    if (value.kind !== "ObjectLiteralExpression" && value.kind !== "NewExpression" && value.kind !== "ArrowFunction" && value.kind !== "FunctionExpression" && value.kind !== "CallExpression"
      && (value.kind !== "Identifier" || value.tsonic.role !== "value")) return { kind: "complete", value: null };
    if (value.kind !== root.kind) return crossed();
    const inspect = read(3);
    if (inspect !== null) return inspect;
    const phase = value.tsonic;
    if (!("convertedType" in phase) || phase.convertedType !== local.storage) return { kind: "complete", value: null };
    if (phase.conversion.kind !== "identity") {
      const paid = read(5);
      if (paid !== null) return paid;
      const applied = phase.conversion.kind === "convert" && phase.conversion.role === "initialization"
        ? phase.conversion.operation.decision : null;
      if (applied?.operation.kind !== "conversion" || applied.operation.embedding.kind !== "conversion"
        || applied.operation.embedding.conversion !== (family === "code" ? "callable" : "nominal-reference-view") || applied.operation.from !== phase.type
        || applied.operation.to !== local.storage || applied.execution.kind !== "pure") return { kind: "complete", value: null };
      view ??= local.storage;
    } else if (phase.type !== local.storage) return { kind: "complete", value: null };
    if (value.kind === "Identifier" && root.kind === "Identifier") {
      if (++aliases > body.locals.length) return crossed();
      receiver = root;
      typedReceiver = value;
      continue;
    }
    return finish(body, root, value, view, typed, declared.id);
  }
}

function localClassReceiver<Open extends LocalRef = never>(source: SourceBarrier, sources: CheckedSourceViews, account: DataflowAccount,
  readyBodyOf: DispatchQueries["readyBodyOf"], body: TirBody, receiver: Extract<Expression<CheckedPhase>, { kind: "Identifier" }>,
  typedReceiver: Extract<Expression<TypedPhase>, { kind: "Identifier" }>, formalClassOf: ((local: LocalRef) => ReachedClass | Open | null) | null,
  crossed: () => never): DataflowResult<LocalReceiver<Open> | null> {
  return localDispatchValue<LocalReceiver<Open>>(sources, account, readyBodyOf, body, receiver, typedReceiver, "class", formalClassOf === null ? null
    : (local, type) => {
      const contextual = formalClassOf(local);
      return contextual === null ? { kind: "complete", value: null } : reachedView(source, sources, account, type, contextual, crossed);
    }, crossed, (owner, root, value, view) => {
    if (root.kind !== "NewExpression" || value.kind !== "NewExpression") return crossed();
    const allocation = placedAllocation(account, root, value);
    if (allocation.kind !== "complete" || allocation.value === null || view === null || view === allocation.value.instance) return allocation;
    const reached = reachedAllocation(source, sources, account, owner, allocation.value, crossed);
    if (reached.kind !== "complete") return reached;
    return reachedView(source, sources, account, view, reached.value, crossed);
  });
}

export function withClassDispatchReceiver<Value, Open extends LocalRef = never>(deps: DispatchDeps, execution: Execution, body: TirBody, carrier: TyId,
  receiver: Expression<CheckedPhase>, typedReceiver: Expression<TypedPhase>, formalClassOf: ((local: LocalRef) => ReachedClass | Open | null) | null,
  crossed: () => never, unproved: () => DataflowStop,
  complete: (instance: TyId, klass: ClassDeclaration<CheckedPhase> | ClassExpression<CheckedPhase>, contextual: ReachedClass | Open | undefined) =>
    DataflowResult<Value>): DataflowResult<Value> {
  const { account, sources, source } = deps;
  const caller = body.body;
  const read = (work = 1) => chargeWork(account, work);
  while (receiver.kind === "ParenthesizedExpression" || typedReceiver.kind === "ParenthesizedExpression") {
    const wrapper = read(2);
    if (wrapper !== null) return wrapper;
    if (receiver.kind !== "ParenthesizedExpression" || typedReceiver.kind !== "ParenthesizedExpression"
      || typedReceiver.id !== receiver.id) return crossed();
    receiver = receiver.expression;
    typedReceiver = typedReceiver.expression;
  }
  if (receiver.kind !== "NewExpression" && receiver.kind !== "CallExpression" && receiver.kind !== "ThisKeyword" && receiver.kind !== "Identifier") return unproved();
  const allocationRead = read(2 + caller.length);
  if (allocationRead !== null) return allocationRead;
  if (typedReceiver.kind !== receiver.kind || typedReceiver.id !== receiver.id
    || sources.nodeOf({ kind: "body", value: { body: caller, node: receiver.id } }) !== receiver)
    return crossed();
  let instance: TyId;
  let targetClass: ItemNodeRef;
  let contextual: ReachedClass | Open | undefined;
  if (receiver.kind === "ThisKeyword" && typedReceiver.kind === "ThisKeyword") {
    const receiverRead = read(3);
    if (receiverRead !== null) return receiverRead;
    const lexical = body.receiver;
    const checkedValue = receiver.tsonic;
    const typedValue = typedReceiver.tsonic;
    if (lexical?.role === "object-method") return unproved();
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
    contextual = execution.environment?.receiver ?? undefined;
  } else {
    if (receiver.kind === "NewExpression" && typedReceiver.kind === "NewExpression") {
      const allocated = placedAllocation(account, receiver, typedReceiver);
      if (allocated.kind !== "complete") return allocated;
      if (allocated.value === null) return unproved();
      ({ targetClass, instance } = allocated.value);
    } else if (receiver.kind === "Identifier" && typedReceiver.kind === "Identifier") {
      const local = localClassReceiver(source, sources, account, deps.queries.readyBodyOf, body, receiver, typedReceiver, formalClassOf, crossed);
      if (local.kind !== "complete") return local;
      if (local.value === null) return unproved();
      ({ targetClass, instance, contextual } = local.value);
    } else if (typedReceiver.kind === "CallExpression") {
      const returned = returnedAllocation(deps, { body: caller, node: receiver.id }, typedReceiver);
      if (returned.kind !== "complete") return returned;
      if (returned.value === null) return unproved();
      ({ targetClass, instance } = returned.value);
      const selectedRead = read(5 + targetClass.owner.length);
      if (selectedRead !== null) return selectedRead;
    } else return crossed();
  }
  const owner = targetClass.owner;
  const klass = sources.nodeOf({ kind: "item", value: targetClass });
  const term = readType(source.types, instance);
  if (klass?.kind !== "ClassDeclaration" && klass?.kind !== "ClassExpression" || klass.tsonic.definition !== owner
    || term.kind !== "declared" || term.facet !== "instance" || term.extent !== null || term.definition !== owner || carrier !== instance)
    return unproved();
  return complete(instance, klass, contextual);
}

export function constructedFormalClass(source: SourceBarrier, sources: CheckedSourceViews, account: DataflowAccount, readyBodyOf: DispatchQueries["readyBodyOf"], body: TirBody,
  original: Expression<CheckedPhase>, operand: Expression<TypedPhase>, sourceType: TyId): DataflowResult<ReachedClass | null> {
  const read = (work = 1) => chargeWork(account, work);
  const invalid = () => throwInvariant({ owner: "pipeline", query: null, origin: original.origin,
    message: "A constructed formal retains its exact checked and typed argument occurrence." });
  while (original.kind === "ParenthesizedExpression" || operand.kind === "ParenthesizedExpression") {
    const wrapper = read(2);
    if (wrapper !== null) return wrapper;
    if (original.kind !== "ParenthesizedExpression" || operand.kind !== "ParenthesizedExpression" || original.id !== operand.id)
      return invalid();
    original = original.expression;
    operand = operand.expression;
  }
  if (original.kind !== "NewExpression" && original.kind !== "Identifier") return { kind: "complete", value: null };
  const paid = read(4 + body.body.length);
  if (paid !== null) return paid;
  if (original.id !== operand.id || sources.nodeOf({ kind: "body", value: { body: body.body, node: original.id } }) !== original)
    return invalid();
  if (original.kind === "NewExpression" && operand.kind === "NewExpression" && !("classConstruction" in operand.tsonic))
    return { kind: "complete", value: null };
  const allocated: DataflowResult<LocalReceiver | null> = original.kind === "NewExpression" && operand.kind === "NewExpression"
    ? placedAllocation(account, original, operand)
    : original.kind === "Identifier" && operand.kind === "Identifier"
      ? localClassReceiver(source, sources, account, readyBodyOf, body, original, operand, null, invalid) : invalid();
  if (allocated.kind !== "complete") return allocated;
  if (allocated.value === null || allocated.value.instance !== sourceType)
    return original.kind === "Identifier" ? { kind: "complete", value: null } : invalid();
  if (allocated.value.contextual !== undefined)
    return { kind: "complete", value: allocated.value.contextual };
  return reachedAllocation(source, sources, account, body, allocated.value, invalid);
}

function reachedAllocation(source: SourceBarrier, sources: CheckedSourceViews, account: DataflowAccount, body: TirBody,
  allocation: AllocatedReceiver, invalid: () => never): DataflowResult<ReachedClass> {
  const read = (work = 1) => chargeWork(account, work);
  const { targetClass, instance: sourceType } = allocation;
  const term = readType(source.types, sourceType);
  const owner = sources.nodeOf({ kind: "item", value: targetClass });
  if (term.kind !== "declared" || term.facet !== "instance" || term.extent !== null || term.definition !== targetClass.owner
    || owner?.kind !== "ClassDeclaration" && owner?.kind !== "ClassExpression" || owner.tsonic.definition !== term.definition) return invalid();
  const prepared = read(1) ?? chargeResultEntries(account, 2);
  if (prepared !== null) return prepared;
  const scopeOf = (definition: DefId) => source.descriptions.get(definition)?.generics ?? invalid();
  const bindings = prepareClassBindings(body.lexicalBindings, scopeOf,
    (work, entries = 0) => read(work) ?? (entries === 0 ? null : chargeResultEntries(account, entries)), invalid)
    (sourceType, term.definition, term.arguments);
  return "kind" in bindings ? bindings : { kind: "complete", value: { type: sourceType, bindings } };
}
