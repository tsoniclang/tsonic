import { boundCallExecution, plainCallSummary, summaryDefinition, summaryKey } from "./summary-key.js";
import type { InvariantFailure, Violation } from "../diag/contract.js";
import { requirePresent } from "../diag/index.js";
import type { DataflowAccount, DataflowResult, DataflowStop } from "../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork } from "../dataflow/index.js";
import { admitArtifactIdentity, admitBindingIdentity, admitExecutionIdentity, admitOwnerIdentity, admitSelectionIdentity, readSuspensionEvidence, recordFinding, selectedMirBody } from "./verification.js";
import type { BlockId, BodyId, BoundProducerId, KeyData, LibraryExportIdentity, NodeId, NodeRef, ProducerId, SourceNodeRef } from "../ids/contract.js";
import { admitIntegerKey, encodeKey, projectionPathId } from "../ids/index.js";
import type { HirCallableEndpoint } from "../ir-hir/contract.js";
import type { MemberSelection, TirAccessorApplication } from "../ir-tir/contract.js";
import { memberSelectionKey } from "../ir-tir/index.js";
import type {
  ArtifactBindings, BodyInstance, Execution, IteratorExecutionRole, MemberKey, MemberStorageSelection,
} from "../ir-types/contract.js";
import { artifactBindingsKey, bindingVectorData, executionKey, memberStorageData, nativeCarrierOf } from "../ir-types/index.js";
import type {
  CallResultOrigin, EscapeTarget, FactsRule, FactsSite, FactsVerificationContext, FieldProjectionIdentityData, MetadataVerificationContext,
  Producer, RelationalArena, RelationalOwner, RelationalSite, Summary,
} from "./contract.js";
import type { MirBody } from "../ir-mir/contract.js";

const missingRow: InvariantFailure = { owner: "ir-facts", query: null, origin: null,
  message: "An admitted relational vector must retain its dense row." };

export const validIndex = (index: number, length: number): boolean =>
  Number.isSafeInteger(index) && index >= 0 && index < length && !Object.is(index, -0);

export const compareNumbers = (left: number, right: number): number => {
  if (Object.is(left, right)) return 0;
  if (Number.isNaN(left)) return 1;
  if (Number.isNaN(right)) return -1;
  if (left === right) return Object.is(left, -0) ? -1 : 1;
  return left < right ? -1 : 1;
};

export function completionIdentity(at: NodeRef, exit: CallResultOrigin["exit"], callee: CallResultOrigin["callee"]): readonly (string | number | null)[] {
  if (callee.kind === "iterator") {
    const role = callee.role;
    return typeof role === "string" ? [at.body, at.node, exit, callee.kind, callee.definition, callee.block, role]
      : [at.body, at.node, exit, callee.kind, callee.definition, callee.block, role.arm, role.member];
  }
  return callee.kind === "accessor" ? [at.body, at.node, exit, callee.kind, callee.definition, callee.role, callee.block]
    : [at.body, at.node, exit, callee.kind, callee.kind === "direct" ? callee.definition : null];
}

function sameIteratorRole(left: IteratorExecutionRole, right: IteratorExecutionRole): boolean {
  return typeof left === "string" ? left === right
    : typeof right !== "string" && Object.is(left.arm, right.arm) && left.member === right.member;
}

export function readIteratorTransfer(account: DataflowAccount, callee: Extract<CallResultOrigin["callee"], { kind: "iterator" }>):
  Extract<CallResultOrigin["callee"], { kind: "iterator" }> | DataflowStop {
  const paid = chargeWork(account, 3) ?? chargeResultEntries(account, 1);
  if (paid !== null) return paid;
  const { definition, block, role } = callee;
  if (typeof role === "string") return { kind: "iterator", definition, block, role };
  const fields = chargeWork(account, 2) ?? chargeResultEntries(account, 1);
  return fields ?? { kind: "iterator", definition, block, role: { arm: role.arm, member: role.member } };
}

type CodeValueIdentity = readonly [BodyId, NodeId, BlockId, number, BodyId];
export function producedValuePoint(account: DataflowAccount,
  producer: Extract<Producer, { readonly kind: "immutable-operation-result" | "handle-formation" }>): DataflowResult<readonly [BodyId, NodeId, BlockId]> {
  const read = chargeWork(account, 4) ?? chargeResultEntries(account, 1);
  if (read !== null) return read;
  const { at, block } = producer;
  return { kind: "complete", value: [at.body, at.node, block] };
}

type ReceivedValuePoint = readonly [BodyId, NodeId, BlockId, BoundProducerId];
export function receivedValuePoint(account: DataflowAccount,
  producer: Extract<Producer, { readonly kind: "returned-handle" }>): DataflowResult<ReceivedValuePoint> {
  const paid = chargeWork(account, 5) ?? chargeResultEntries(account, 1);
  if (paid !== null) return paid;
  const { at, block, source } = producer;
  return { kind: "complete", value: [at.body, at.node, block, source] };
}

export function returnedHandleAt(account: DataflowAccount, context: FactsVerificationContext, graph: MirBody,
  caller: Execution, point: ReceivedValuePoint): DataflowResult<Summary | null> {
  const lookup = chargeWork(account, 4);
  if (lookup !== null) return lookup;
  const [body, node, block, source] = point;
  const row = validIndex(block, graph.blocks.length) ? graph.blocks[block] : undefined;
  const term = row?.id === block ? row.terminator : undefined;
  if (term?.kind !== "call" || term.step !== null) return { kind: "complete", value: null };
  const site = chargeWork(account, 4);
  if (site !== null) return site;
  const at = term.tir;
  const qualified = at.body;
  const widths = chargeWork(account, qualified.length + graph.body.length + body.length);
  if (widths !== null) return widths;
  if (graph.body !== body || qualified !== body || at.node !== node) return { kind: "complete", value: null };
  const selected = plainCallSummary(term, context, account, caller);
  if (selected.kind !== "complete") return selected;
  const paid = chargeWork(account, 6);
  if (paid !== null) return paid;
  const target = selected.value;
  if (target?.key.kind !== "body" || !target.returns) return { kind: "complete", value: null };
  const arena = target.arena;
  const subject = validIndex(source, arena.boundProducers.length) ? arena.boundProducers[source] : undefined;
  if (subject?.id !== source) return { kind: "complete", value: null };
  const read = chargeWork(account, 6);
  if (read !== null) return read;
  const actual = arena.producers[subject.producer];
  if (actual?.id !== subject.producer || actual.path !== null || actual.kind !== "handle-formation" && actual.kind !== "returned-handle")
    return { kind: "complete", value: null };
  const result = target.result;
  const origins = arena.origins[result];
  if (origins?.id !== result) return { kind: "complete", value: null };
  const alternatives = origins.producers;
  for (let index = 0; index < alternatives.length; index++) {
    const next = chargeWork(account, 1);
    if (next !== null) return next;
    if (alternatives[index] !== source) continue;
    const stable = readSuspensionEvidence(account, context, target.key.execution, null);
    if (stable.kind !== "complete") return stable;
    const open = chargeWork(account, 1);
    if (open !== null) return open;
    const handles = stable.value?.handles;
    if (handles === undefined) break;
    for (let ordinal = 0; ordinal < handles.length; ordinal++) {
      const check = chargeWork(account, 2);
      if (check !== null) return check;
      const witness = handles[ordinal];
      if (witness?.producer !== source) continue;
      const fields = chargeWork(account, 6);
      if (fields !== null) return fields;
      return { kind: "complete", value: witness.context === subject.context && witness.node === actual.at.node && witness.block === actual.block ? target : null };
    }
    break;
  }
  return { kind: "complete", value: null };
}

export function receivedComputation(account: DataflowAccount, factory: Summary, source: BoundProducerId, exit: "return" | "unwind"):
  DataflowResult<Execution | null> {
  const read = chargeWork(account, 2);
  if (read !== null) return read;
  const points = factory.initialization.points;
  for (let ordinal = points.length - 1; ordinal >= 0; ordinal--) {
    const check = chargeWork(account, 4);
    if (check !== null) return check;
    const actual = points[ordinal];
    if (actual?.kind === "drive-field-need" || actual?.kind === "drive-cell-need") continue;
    if (actual?.kind !== "completed") break;
    if (actual.exit !== exit) continue;
    const handle = actual.handle;
    if (handle.producer !== source) continue;
    const owner = handle.owner;
    if (owner.kind !== "summary") break;
    if (owner.key !== factory.key) {
      const paid = admitOwnerIdentity(owner, account) ?? admitOwnerIdentity({ kind: "summary", key: factory.key }, account);
      if (paid !== null) return paid;
      if (summaryKey(owner.key) !== summaryKey(factory.key)) break;
    }
    return { kind: "complete", value: actual.computation };
  }
  return { kind: "complete", value: null };
}

export function handleTargetAt(account: DataflowAccount, context: FactsVerificationContext, graph: MirBody,
  point: readonly [BodyId, NodeId, BlockId], use: "held-value" | "eager-call" | { readonly creator: Execution; readonly completion: { readonly computation: Execution } }): DataflowResult<BodyInstance | null> {
  const lookup = chargeWork(account, 2);
  if (lookup !== null) return lookup;
  const [body, node, block] = point;
  const row = validIndex(block, graph.blocks.length) ? graph.blocks[block] : undefined;
  const term = row?.id === block ? row.terminator : undefined;
  if (term?.kind !== "call") return { kind: "complete", value: null };
  const read = chargeWork(account, 7);
  if (read !== null) return read;
  const source = term.tir;
  const qualified = source.body;
  const width = chargeWork(account, qualified.length + body.length);
  if (width !== null) return width;
  const destination = term.destination;
  const callee = term.callee;
  if (source.node !== node || qualified !== body || graph.body !== body || destination === null && use !== "eager-call" || term.step !== null || callee.kind !== "direct")
    return { kind: "complete", value: null };
  const open = chargeWork(account, 8);
  if (open !== null) return open;
  const { decision, activation } = callee.resolution;
  if (activation === null || decision.activation === null || decision.activation !== context.nativeFacts.handleActivation
    || use === "eager-call" && decision.activation !== "at-creation"
    || decision.api.role !== "api-body" || destination !== null && graph.places[destination]?.storage !== decision.result) return { kind: "complete", value: null };
  const identity = chargeWork(account, activation.body.length + decision.api.declaration.length) ?? admitArtifactIdentity(activation.bindings, account);
  if (identity !== null) return identity;
  if (decision.api.body !== activation.body) return { kind: "complete", value: null };
  const fields = chargeWork(account, 12);
  if (fields !== null) return fields;
  const target = context.tirBody(activation);
  const cost = accountFailure(account) ?? admitArtifactIdentity(target.bindings, account);
  if (cost !== null) return cost;
  const signature = target.signature;
  const matches = target.body === activation.body && artifactBindingsKey(target.bindings) === artifactBindingsKey(activation.bindings)
    && target.owner === decision.api.declaration && (target.asynchronous || target.generator)
    && signature !== null && signature === decision.completion.signature && target.completion === decision.completion.completion
    && target.sent === decision.completion.sent && target.yielded === decision.completion.yielded
    && context.types.signatures[signature]?.result === decision.result;
  if (!matches || typeof use === "string") return { kind: "complete", value: matches ? activation : null };
  const selected = boundCallExecution(term, context, account, use.creator, activation, null);
  if (selected.kind !== "complete") return selected;
  if (selected.value === null) return { kind: "complete", value: null };
  const offer = chargeWork(account, 1);
  if (offer !== null) return offer;
  const offered = use.completion.computation;
  if (selected.value !== offered) {
    const compare = admitExecutionIdentity(selected.value, account) ?? admitExecutionIdentity(offered, account);
    if (compare !== null) return compare;
    if (executionKey(selected.value) !== executionKey(offered)) return { kind: "complete", value: null };
  }
  return { kind: "complete", value: activation };
}

export function codeValueIdentity(account: DataflowAccount,
  producer: Extract<Producer, { readonly kind: "code-value" }>): DataflowResult<CodeValueIdentity> {
  const read = chargeWork(account, 6) ?? chargeResultEntries(account, 1);
  if (read !== null) return read;
  const { at, block, statement, creator } = producer;
  return { kind: "complete", value: [at.body, at.node, block, statement, creator] };
}

export const fieldProjectionIdentityData: FieldProjectionIdentityData = member => {
  const { decision } = member;
  const { location } = decision;
  return location.kind === "data" && location.receiver === "by-reference" && location.check.kind === "none"
    && member.getter === null && member.setter === null && decision.getter === null && decision.setter === null
    ? ["storage", memberStorageData(decision)]
    : ["selection", memberSelectionKey(member)];
};

export function sameFieldProjection(first: MemberSelection, second: MemberSelection, account: DataflowAccount): boolean | DataflowStop {
  const read = chargeWork(account, 1);
  if (read !== null) return read;
  if (first === second) return true;
  const admission = admitSelectionIdentity(first, account) ?? admitSelectionIdentity(second, account);
  return admission ?? (encodeKey(fieldProjectionIdentityData(first)) === encodeKey(fieldProjectionIdentityData(second)));
}

export const relationalUsage = (arena: RelationalArena, account: DataflowAccount): DataflowResult<{
  readonly records: number; readonly references: number; readonly depth: number; readonly alternatives: number;
}> => {
  const initial = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
  if (initial !== null) return initial;
  const depths: number[] = [];
  let references = 0; let depth = 0; let alternatives = 0;
  let cells = arena.cells.length;
  for (const cell of arena.cells) {
    const work = chargeWork(account, 1);
    if (work !== null) return work;
    if (cell === undefined) continue;
    cells += cell.lifetimes.length;
    references += 1 + cell.lifetimes.length * 2;
  }
  for (const path of arena.projections) {
    const work = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
    if (work !== null) return work;
    const parent = path.parent === null ? 0 : depths[path.parent];
    const current = parent === undefined ? 0 : parent + 1;
    depths.push(current);
    if (current > depth) depth = current;
    if (path.parent !== null) references += 1;
  }
  for (const producer of arena.producers) {
    const work = chargeWork(account, 1);
    if (work !== null) return work;
    if (producer.path !== null) references += 1;
    if (producer.kind === "returned-handle") references += 1;
  }
  for (const value of arena.contexts) {
    const work = chargeWork(account, 1);
    if (work !== null) return work;
    references += (value.receiver === null ? 0 : 1) + value.arguments.length;
    const captures = value.captures;
    for (let index = 0; index < captures.length; index += 1) {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      const capture = captures[index];
      if (capture !== undefined) references += "origins" in capture ? 1 : 2;
    }
  }
  for (const origins of arena.origins) {
    const work = chargeWork(account, 1);
    if (work !== null) return work;
    if (origins.producers.length > alternatives) alternatives = origins.producers.length;
    references += origins.producers.length + (origins.kind === "open" ? origins.boundaries.length : 0);
  }
  for (const boundary of arena.boundaries) {
    const work = chargeWork(account, 1);
    if (work !== null) return work;
    references += 2 + (boundary.owner === null ? 0 : 1);
  }
  references += arena.boundProducers.length * 2;
  return { kind: "complete", value: { records: cells + arena.projections.length + arena.producers.length + arena.contexts.length +
    arena.boundProducers.length + arena.origins.length + arena.boundaries.length, references, depth, alternatives } };
};

export const sameBindings = (left: ArtifactBindings, right: ArtifactBindings): boolean =>
  artifactBindingsKey(left) === artifactBindingsKey(right);

export const ownerKey = (owner: RelationalOwner): string => encodeKey([owner.kind, owner.kind === "body"
  ? executionKey(owner.execution) : summaryKey(owner.key)]);

type RelationalSiteData = readonly (string | number | null)[];

const nodeSiteData = (node: SourceNodeRef): RelationalSiteData => node.kind === "body"
  ? ["node", "body", node.value.body, node.value.node] : ["node", "item", node.value.owner, node.value.node];

const declaredSiteData = (identity: LibraryExportIdentity, ordinal: number): RelationalSiteData => [
  "declared", identity.module.providerId, identity.module.providerVersion, identity.module.packageName,
  identity.module.moduleSpecifier, identity.module.providerModuleId, identity.exportId, identity.memberId, identity.signatureId, ordinal,
];

export const relationalSiteData = (site: RelationalSite): RelationalSiteData => site.kind === "node"
  ? nodeSiteData(site.node) : declaredSiteData(site.identity, site.site);

export const escapeData = (target: EscapeTarget): KeyData => {
  switch (target.kind) {
    case "return": case "throw": return [target.kind];
    case "receiver": return [target.kind, target.path];
    case "parameter": case "capture": return [target.kind, target.index, target.path];
    case "shared": return [target.kind, target.definition, target.path];
    case "callback": case "suspension": return [target.kind, relationalSiteData(target.at)];
    case "external": return [target.kind, target.boundary];
  }
};

type RelationalFindingSite = Extract<FactsSite, { readonly kind: "node" | "declared-site" }>;

const relationalSite = (owner: RelationalOwner, at: RelationalSite): RelationalFindingSite => at.kind === "node"
  ? { kind: "node", at: at.node } : { kind: "declared-site", owner, identity: at.identity, site: at.site };

export const ownerSite = (owner: RelationalOwner): FactsSite => owner.kind === "body"
  ? { kind: "execution", execution: owner.execution } : { kind: "summary", summary: owner.key };

export const nodeOwnedBy = (owner: RelationalOwner, node: SourceNodeRef, context: FactsVerificationContext): boolean => {
  if (owner.kind === "body") return node.kind === "body" && node.value.body === owner.execution.instance.body;
  if (owner.key.kind === "body") return node.kind === "body" && node.value.body === owner.key.execution.instance.body;
  const source = context.declarationSourceOf(owner.key.execution.request.definition);
  if (source === null || source.value.node !== node.value.node) return false;
  return source.kind === "body" ? node.kind === "body" && source.value.body === node.value.body
    : node.kind === "item" && source.value.owner === node.value.owner;
};


const collectStorageOrigins = (
  member: MemberStorageSelection, site: FactsSite, context: MetadataVerificationContext,
  violations: Violation<FactsRule, FactsSite>[], account: DataflowAccount,
): DataflowStop | null => {
  const key = (value: MemberKey): DataflowStop | null => {
    const work = chargeWork(account, 1);
    if (work !== null) return work;
    return value.kind === "symbol" && !context.definitionExists(value.declaration)
      ? recordFinding(account, violations, "last", "producer-resolves", site, "A selected member symbol key retains its actual declaration.") : null;
  };
  const first = key(member.key);
  if (first !== null) return first;
  for (const origin of member.origins) {
    const work = chargeWork(account, 1);
    if (work !== null) return work;
    switch (origin.kind) {
      case "declared":
        if (!context.definitionExists(origin.declaration)) {
          const stop = recordFinding(account, violations, "last", "producer-resolves", site, "A selected member origin retains its actual declaration.");
          if (stop !== null) return stop;
        }
        break;
      case "class-prototype":
        if (!context.definitionExists(origin.owner)) {
          const stop = recordFinding(account, violations, "last", "producer-resolves", site, "A selected member origin retains its actual declaration.");
          if (stop !== null) return stop;
        }
        break;
      case "intrinsic":
        break;
      case "source-member":
        if (!context.nodeExists({ kind: "body", value: origin.occurrence })) {
          const stop = recordFinding(account, violations, "last", "node-resolves", site, "A selected data-property member origin retains its actual qualified source occurrence.");
          if (stop !== null) return stop;
        }
        break;
      case "mapped": {
        if (!context.nodeExists(origin.owner)) {
          const stop = recordFinding(account, violations, "last", "node-resolves", site, "A selected member origin retains its actual qualified source occurrence.");
          if (stop !== null) return stop;
        }
        const stop = key(origin.key);
        if (stop !== null) return stop;
        break;
      }
    }
  }
  return null;
};

const collectStorageDeclarations = (
  member: MemberStorageSelection, site: FactsSite, context: MetadataVerificationContext,
  violations: Violation<FactsRule, FactsSite>[], account: DataflowAccount,
): DataflowStop | null => {
  for (const selected of member.selectedDeclarations) {
    const work = chargeWork(account, 1);
    if (work !== null) return work;
    if (!context.definitionExists(selected)) {
      const stop = recordFinding(account, violations, "last", "producer-resolves", site, "A selected member retains its actual selected declaration group.");
      if (stop !== null) return stop;
    }
  }
  return null;
};

export const collectStorageChecks = (
  member: MemberStorageSelection, site: FactsSite, context: MetadataVerificationContext,
  violations: Violation<FactsRule, FactsSite>[], account: DataflowAccount,
): DataflowStop | null =>
  collectStorageOrigins(member, site, context, violations, account)
    ?? collectStorageDeclarations(member, site, context, violations, account);

export const collectSelectionChecks = (
  selection: MemberSelection, site: FactsSite, context: FactsVerificationContext,
  violations: Violation<FactsRule, FactsSite>[], account: DataflowAccount,
): DataflowStop | null => {
  const type = (id: number | null): DataflowStop | null => {
    const work = chargeWork(account, 1);
    if (work !== null) return work;
    return id !== null && (!validIndex(id, context.types.terms.length) || context.types.terms[id] === undefined)
      ? recordFinding(account, violations, "last", "type-resolves", site, "A selected member type resolves in the actual supplied type table.") : null;
  };
  const endpoint = (value: HirCallableEndpoint | null): DataflowStop | null => {
    const work = chargeWork(account, 1);
    if (work !== null) return work;
    if (value === null) return null;
    if (!context.definitionExists(value.declaration)) {
      const stop = recordFinding(account, violations, "last", "producer-resolves", site, "A selected member endpoint retains its actual declaration.");
      if (stop !== null) return stop;
    }
    return !validIndex(value.signature, context.types.signatures.length) || !Object.is(context.types.signatures[value.signature]?.id, value.signature)
      ? recordFinding(account, violations, "last", "signature-resolves", site, "A selected member endpoint resolves in the actual supplied signature table.") : null;
  };
  const initial = chargeWork(account, 1);
  if (initial !== null) return initial;
  const member = selection.decision;
  const selected = collectStorageOrigins(member, site, context, violations, account)
    ?? type(member.read) ?? type(member.write) ?? endpoint(member.getter) ?? endpoint(member.setter)
    ?? collectStorageDeclarations(member, site, context, violations, account);
  if (selected !== null) return selected;
  const checkAccessor = (read: () => TirAccessorApplication | null): DataflowStop | null => {
    const work = chargeWork(account, 1);
    if (work !== null) return work;
    const arm = read();
    if (arm === null) return null;
    const signature = arm.signature;
    return !validIndex(signature, context.types.signatures.length)
      || !Object.is(context.types.signatures[signature]?.id, signature)
      ? recordFinding(account, violations, "last", "signature-resolves", site, "A selected member completion retains its actual signature.") : null;
  };
  return checkAccessor(() => selection.getter) ?? checkAccessor(() => selection.setter);
};


export const verifyRelationalArena = (
  arena: RelationalArena,
  owner: RelationalOwner,
  context: FactsVerificationContext,
  account: DataflowAccount,
): DataflowStop | { readonly kind: "complete"; readonly violations: readonly Violation<FactsRule, FactsSite>[];
  readonly codeValues: ReadonlyMap<ProducerId, CodeValueIdentity> | null } => {
  const initial = chargeWork(account, 1) ?? chargeResultEntries(account, 6);
  if (initial !== null) return initial;
  const admittedOwner = admitOwnerIdentity(owner, account);
  if (admittedOwner !== null) return admittedOwner;
  const violations: Violation<FactsRule, FactsSite>[] = [];
  const report = (rule: FactsRule, site: FactsSite, text: string): DataflowStop | null =>
    recordFinding(account, violations, "last", rule, site, text);
  let canonical: RelationalArena | null | undefined;
  const readCanonical = (): DataflowStop | null => {
    if (canonical !== undefined) return null;
    const lookup = chargeWork(account, 1);
    if (lookup !== null) return lookup;
    canonical = context.arenaOf(owner);
    return accountFailure(account);
  };
  let selectedGraph: MirBody | null | undefined;
  const readGraph = (): DataflowStop | null => {
    if (selectedGraph !== undefined) return null;
    const execution = owner.kind === "body" ? owner.execution : owner.key.kind === "body" ? owner.key.execution : null;
    if (execution === null) { selectedGraph = null; return null; }
    const actual = selectedMirBody(execution, context, account);
    if (actual.kind !== "complete") return actual;
    selectedGraph = actual.value;
    return null;
  };
  let literalTexts: ReadonlySet<string> | null | undefined;
  const readLiteralTexts = (): DataflowStop | null => {
    if (literalTexts !== undefined) return null;
    const stopped = readGraph();
    if (stopped !== null) return stopped;
    if (selectedGraph == null) { literalTexts = null; return null; }
    const allocation = chargeResultEntries(account, 1);
    if (allocation !== null) return allocation;
    const texts = new Set<string>();
    const { constants } = selectedGraph;
    const readType = (type: number) => chargeWork(account, 1) === null ? context.types.terms[type] : null;
    for (let position = 0; position < constants.length; position += 1) {
      const step = chargeWork(account, 1);
      if (step !== null) return step;
      const row = constants[position];
      if (row === undefined || row.id !== position) continue;
      const value = row.value;
      if (value.kind !== "literal" || value.value.kind !== "string") continue;
      const carrier = nativeCarrierOf(context.types, row.type, readType);
      const found = carrier.kind === "needs-selected-association" ? readType(carrier.type) : undefined;
      const stopped = accountFailure(account);
      if (stopped !== null) return stopped;
      if (found?.kind !== "string") continue;
      const field = chargeWork(account, 1);
      if (field !== null) return field;
      const text = value.value.value;
      const width = chargeWork(account, text.length);
      if (width !== null) return width;
      if (texts.has(text)) continue;
      const growth = chargeResultEntries(account, 1);
      if (growth !== null) return growth;
      texts.add(text);
    }
    literalTexts = texts;
    return null;
  };
  const checkSite = (site: RelationalFindingSite): DataflowStop | null => {
    if (site.kind === "declared-site") {
      if (!context.libraryExportExists(site.identity)) {
        { const stop = report("relational-site-resolves", site, "A declared relational site must name an existing library export."); if (stop !== null) return stop; }
      }
      const count = context.declaredSiteCount(site.identity);
      if (count === null || !validIndex(site.site, count)) {
        { const stop = report("declared-site-ordinal", site, "A logical site ordinal must name an actual declared allocation site of that export."); if (stop !== null) return stop; }
      }
    } else {
      if (!context.nodeExists(site.at)) {
        { const stop = report("relational-site-resolves", site, "A relational site must retain an existing qualified source occurrence."); if (stop !== null) return stop; }
      }
      if (!nodeOwnedBy(owner, site.at, context)) {
        { const stop = report("cross-owner-qualified", site, "A relational occurrence must belong to the same actual body or summary owner."); if (stop !== null) return stop; }
      }
    }
    return null;
  };
  const projections = new Set<string>();
  for (let index = 0; index < arena.projections.length; index += 1) {
    const step = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
    if (step !== null) return step;
    const path = arena.projections[index];
    if (path === undefined) {
      const stop = report("projection-id-dense", { kind: "projection", owner, projection: projectionPathId(index) },
        "Projection IDs must equal their dense arena positions.");
      if (stop !== null) return stop;
      continue;
    }
    const site: FactsSite = { kind: "projection", owner, projection: path.id };
    if (path.id !== index || !validIndex(path.id, arena.projections.length)) { const stop = report("projection-id-dense", site, "Projection IDs must equal their dense arena positions."); if (stop !== null) return stop; }
    if (path.parent !== null && (!validIndex(path.parent, index) || !Object.is(arena.projections[path.parent]?.id, path.parent))) {
      { const stop = report("projection-parent-precedes", site, "A projection parent must reference an earlier row of the same arena."); if (stop !== null) return stop; }
    }
    const projection = path.projection;
    if (projection.kind === "field" || projection.kind === "method-value") {
      { const stop = collectSelectionChecks(projection.member, site, context, violations, account); if (stop !== null) return stop; }
    }
    if (projection.kind === "field" || projection.kind === "method-value") {
      const stop = admitSelectionIdentity(projection.member, account);
      if (stop !== null) return stop;
    }
    let constant: bigint | null = null;
    if (projection.kind === "index") {
      const beforeRead = chargeWork(account, 1);
      if (beforeRead !== null) return beforeRead;
      constant = projection.constant;
      const width = admitIntegerKey(constant, count => chargeWork(account, count));
      if (width !== null) return width;
    }
    const data: KeyData = projection.kind === "field" ? [projection.kind, fieldProjectionIdentityData(projection.member)]
      : projection.kind === "method-value" ? [projection.kind, memberSelectionKey(projection.member)]
        : constant !== null ? [projection.kind, constant] : [projection.kind];
    const key = encodeKey([path.parent, data]);
    if (projections.has(key)) { const stop = report("projection-unique", site, "A parent and selected projection must identify exactly one arena row."); if (stop !== null) return stop; }
    projections.add(key);
  }
  const producers = new Set<string>();
  let codeValues: Map<ProducerId, CodeValueIdentity> | null = null;
  const producerRows = arena.producers;
  for (let index = 0; index < producerRows.length; index += 1) {
    const step = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
    if (step !== null) return step;
    const producer = requirePresent(producerRows[index], missingRow);
    const previousFindings = violations.length;
    const site: FactsSite = { kind: "producer", owner, producer: producer.id };
    if (producer.id !== index || !validIndex(producer.id, producerRows.length)) { const stop = report("producer-id-dense", site, "Producer IDs must equal their dense arena positions."); if (stop !== null) return stop; }
    if (producer.path !== null && (!validIndex(producer.path, arena.projections.length) || !Object.is(arena.projections[producer.path]?.id, producer.path))) {
      { const stop = report("producer-resolves", site, "A producer projection must resolve in its own relational arena."); if (stop !== null) return stop; }
    }
    let identity: KeyData;
    let allocation: RelationalSiteData | null = null;
    switch (producer.kind) {
      case "code-value": {
        const offered = codeValueIdentity(account, producer);
        if (offered.kind !== "complete") return offered;
        const [body, node, block, statement, creator] = offered.value;
        const qualify = chargeWork(account, body.length + creator.length);
        if (qualify !== null) return qualify;
        identity = offered.value;
        const stopped = readGraph();
        if (stopped !== null) return stopped;
        const blockRead = chargeWork(account, 1);
        if (blockRead !== null) return blockRead;
        const position = selectedGraph != null && validIndex(block, selectedGraph.blocks.length) ? selectedGraph.blocks[block] : undefined;
        const statementRead = position?.id === block ? chargeWork(account, 1) : null;
        if (statementRead !== null) return statementRead;
        const actual = position?.id === block && validIndex(statement, position.statements.length) ? position.statements[statement] : undefined;
        const value = actual?.kind === "assign" ? actual.value : null;
        if (producer.path !== null || actual?.tir.body !== body || actual.tir.node !== node || value?.kind !== "closure"
          || value.instance.body !== creator || value.instance.bindings.kind !== "parametric" || value.captures.length !== 0) {
          const failure = report("producer-resolves", site, "A code value must retain the exact qualified native closure formation in its execution.");
          if (failure !== null) return failure;
          break;
        }
        const lookup = readCanonical() ?? chargeWork(account, 1);
        if (lookup !== null) return lookup;
        const expected = canonical?.producers[index];
        let matches = expected === producer;
        if (!matches && expected?.kind === "code-value" && expected.id === index && expected.path === null) {
          const earned = codeValueIdentity(account, expected);
          if (earned.kind !== "complete") return earned;
          const [originalBody, originalNode, originalBlock, originalStatement, originalCreator] = earned.value;
          const compare = chargeWork(account, body.length + originalBody.length + creator.length + originalCreator.length);
          if (compare !== null) return compare;
          matches = originalBody === body && originalNode === node && originalBlock === block
            && originalStatement === statement && originalCreator === creator;
        }
        if (!matches) {
          const failure = report("producer-resolves", site, "A code value must retain its actual reached row in the independently supplied arena.");
          if (failure !== null) return failure;
        } else if (owner.kind === "body" && previousFindings === violations.length) {
          const retained = chargeResultEntries(account, codeValues === null ? 2 : 1);
          if (retained !== null) return retained;
          (codeValues ??= new Map()).set(producer.id, offered.value);
        }
        break;
      }
      case "returned-handle": {
        const offered = receivedValuePoint(account, producer);
        if (offered.kind !== "complete") return offered;
        identity = offered.value;
        const [body, node, block, source] = offered.value;
        const width = chargeWork(account, body.length) ?? chargeResultEntries(account, 3);
        if (width !== null) return width;
        const checked = checkSite({ kind: "node", at: { kind: "body", value: { body, node } } });
        if (checked !== null) return checked;
        if (violations.length !== previousFindings) break;
        const lookup = readCanonical() ?? chargeWork(account, 3);
        if (lookup !== null) return lookup;
        const expected = canonical?.producers[index];
        let same = expected?.kind === producer.kind && expected.id === index && producer.path === null && expected.path === null;
        if (same && expected !== producer && expected?.kind === producer.kind) {
          const earned = receivedValuePoint(account, expected);
          if (earned.kind !== "complete") return earned;
          const [actualBody, actualNode, actualBlock, actualSource] = earned.value;
          const cost = chargeWork(account, actualBody.length);
          if (cost !== null) return cost;
          same = actualBody === body && actualNode === node && actualBlock === block && actualSource === source;
        }
        if (same) {
          const graph = readGraph();
          if (graph !== null) return graph;
          const caller = owner.kind === "body" ? owner.execution : owner.key.kind === "body" ? owner.key.execution : null;
          const match = selectedGraph == null || caller === null ? null : returnedHandleAt(account, context, selectedGraph, caller, offered.value);
          if (match !== null && match.kind !== "complete") return match;
          same = match?.value != null;
        }
        if (!same) {
          const finding = report("producer-resolves", site, "A received handle retains the actual normal result subject of its selected call.");
          if (finding !== null) return finding;
        }
        break;
      }
      case "immutable-operation-result": case "handle-formation": {
        const offered = producedValuePoint(account, producer);
        if (offered.kind !== "complete") return offered;
        const [body, node, block] = offered.value;
        const width = chargeWork(account, body.length) ?? chargeResultEntries(account, 3);
        if (width !== null) return width;
        identity = offered.value;
        const checked = checkSite({ kind: "node", at: { kind: "body", value: { body, node } } });
        if (checked !== null) return checked;
        if (violations.length !== previousFindings) break;
        const lookup = readCanonical() ?? chargeWork(account, 1);
        if (lookup !== null) return lookup;
        const expected = canonical?.producers[index];
        let same = producer.path === null && expected?.kind === producer.kind && expected.id === index && expected.path === null;
        if (same && expected !== producer && expected?.kind === producer.kind) {
          const earned = producedValuePoint(account, expected);
          if (earned.kind !== "complete") return earned;
          const [expectedBody, expectedNode, expectedBlock] = earned.value;
          const compare = chargeWork(account, expectedBody.length);
          if (compare !== null) return compare;
          same = expectedBody === body && expectedNode === node && expectedBlock === block;
        }
        if (same) {
          const graph = readGraph();
          if (graph !== null) return graph;
          same = false;
          if (producer.kind === "handle-formation" && selectedGraph != null) {
            const target = handleTargetAt(account, context, selectedGraph, offered.value, "held-value");
            if (target.kind !== "complete") return target;
            same = target.value !== null;
          } else if (producer.kind === "immutable-operation-result" && selectedGraph != null) {
            const lookup = chargeWork(account, 2);
            if (lookup !== null) return lookup;
            const row = validIndex(block, selectedGraph.blocks.length) ? selectedGraph.blocks[block] : undefined;
            const term = row?.id === block ? row.terminator : undefined;
            if (term?.kind === "invoke") {
              const read = chargeWork(account, 8);
              if (read !== null) return read;
              const decision = term.operation.decision;
              const point = term.tir;
              const qualified = point.body;
              const cost = chargeWork(account, qualified.length);
              if (cost !== null) return cost;
              const destination = term.destination;
              const operation = decision.operation;
              same = point.node === node && qualified === body && term.step === null && operation.kind === "string-operator" && operation.operator === "+"
                && destination !== null && selectedGraph.places[destination]?.storage === decision.result && context.types.terms[decision.result]?.kind === "string"
                && decision.execution.kind === "invocation" && !decision.execution.writesStorage
                && decision.execution.failure === (context.nativeFacts.allocationFailure === "abort" ? "abort" : "unwind");
            }
          }
        }
        if (!same) {
          const finding = report("producer-resolves", site, producer.kind === "handle-formation"
            ? "A handle requires its reached creating call, selected suspended execution and immediate destination."
            : "An immutable operation result requires its reached producing operation and normal destination in this execution.");
          if (finding !== null) return finding;
        }
        break;
      }
      case "immutable-string": {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        const text = producer.text;
        const width = chargeWork(account, text.length);
        if (width !== null) return width;
        identity = text;
        const setup = readCanonical();
        if (setup !== null) return setup;
        const expected = canonical?.producers[index];
        let same = expected === producer;
        if (!same && expected?.kind === "immutable-string" && expected.path === null && expected.id === index) {
          const opening = chargeWork(account, 1);
          if (opening !== null) return opening;
          const authored = expected.text;
          const compare = chargeWork(account, authored.length);
          if (compare !== null) return compare;
          same = authored === text;
        }
        if (same && producer.path === null) {
          const read = readLiteralTexts();
          if (read !== null) return read;
        }
        if (!same || producer.path !== null || literalTexts?.has(text) !== true) {
          const finding = report("producer-resolves", site, "An immutable string producer must name its actual native MIR value in this relational arena.");
          if (finding !== null) return finding;
        }
        break;
      }
      case "allocation": {
        const work = chargeWork(account, 1);
        if (work !== null) return work;
        const occurrence = relationalSite(owner, producer.at);
        const stop = checkSite(occurrence);
        if (stop !== null) return stop;
        allocation = occurrence.kind === "node" ? nodeSiteData(occurrence.at) : declaredSiteData(occurrence.identity, occurrence.site);
        identity = allocation;
        break;
      }
      case "parameter":
      case "capture":
        identity = producer.index;
        if (!Number.isSafeInteger(producer.index) || producer.index < 0 || Object.is(producer.index, -0)) {
          { const stop = report("producer-resolves", site, "A formal or captured producer retains its actual nonnegative index."); if (stop !== null) return stop; }
        }
        break;
      case "receiver": identity = null; break;
      case "local": {
        const stop = chargeWork(account, 1 + producer.local.body.length) ?? chargeResultEntries(account, 2);
        if (stop !== null) return stop;
        identity = [producer.local.body, producer.local.local];
        const selected = owner.kind === "body" ? owner.execution : owner.key.kind === "body" ? owner.key.execution : null;
        let exists = false;
        if (selected !== null && producer.local.body === selected.instance.body
          && Number.isSafeInteger(producer.local.local) && producer.local.local >= 0 && !Object.is(producer.local.local, -0)) {
          exists = context.localExists(producer.local);
          const failure = accountFailure(account);
          if (failure !== null) return failure;
        }
        if (!exists) {
          const finding = report("producer-resolves", site, "A local location retains an actual qualified source local of its selected owning body.");
          if (finding !== null) return finding;
        }
        break;
      }
      case "cell-content":
        identity = [producer.cell, producer.phase];
        if (!validIndex(producer.cell, arena.cells.length) || !Object.is(arena.cells[producer.cell]?.id, producer.cell))
          { const stop = report("producer-resolves", site, "Shared content symbols retain an actual cell and their distinct entry or uncontrolled-time boundary."); if (stop !== null) return stop; }
        break;
      case "shared":
        identity = producer.definition;
        if (!context.definitionExists(producer.definition)) {
          { const stop = report("producer-resolves", site, "A shared producer must name an existing declaration."); if (stop !== null) return stop; }
        }
        break;
      case "suspension-input": {
        const work = chargeWork(account, 2);
        if (work !== null) return work;
        const at = producer.at;
        const stop = checkSite({ kind: "node", at: { kind: "body", value: at } });
        if (stop !== null) return stop;
        identity = [at.body, at.node, producer.block, producer.channel];
        break;
      }
      case "created-call-result": case "immutable-call-result": case "open-call-result": {
        const work = chargeWork(account, 2);
        if (work !== null) return work;
        const at = producer.at;
        const stop = checkSite({ kind: "node", at: { kind: "body", value: at } });
        if (stop !== null) return stop;
        const source = producer.callee;
        const callee = source.kind === "iterator" ? readIteratorTransfer(account, source) : source;
        if (callee.kind === "resource-limit" || callee.kind === "refused") return callee;
        const kind = callee.kind;
        const definition = kind === "indirect" ? null : callee.definition;
        const exit = producer.exit;
        if (kind === "accessor" || kind === "iterator") {
          const paid = chargeWork(account, 4 + at.body.length + callee.definition.length);
          if (paid !== null) return paid;
          const selected = owner.kind === "body" ? owner.execution : owner.key.kind === "body" ? owner.key.execution : null;
          let graph: MirBody | null = null;
          if (selected !== null) {
            const ready = selectedMirBody(selected, context, account);
            if (ready.kind !== "complete") return ready;
            graph = ready.value;
          }
          const position = callee.block;
          const block = graph !== null && validIndex(position, graph.blocks.length) ? graph.blocks[position] : undefined;
          const actual = block?.terminator;
          const call = block?.id === position && actual?.kind === "call" && actual.tir.body === at.body && actual.tir.node === at.node ? actual : null;
          let matches = false;
          if (callee.kind === "accessor") matches = call?.callee.kind === "accessor" && call.callee.role === callee.role
            && call.callee.endpoint.declaration === definition;
          else if (call?.callee.kind === "iterator" && selected !== null) {
            const read = chargeWork(account, 2);
            if (read !== null) return read;
            const role = callee.role;
            const physical = call.callee.role;
            if (typeof role !== "string" || typeof physical !== "string") {
              const members = chargeWork(account, 4);
              if (members !== null) return members;
            }
            if (sameIteratorRole(role, physical)) {
              const reached = context.dispatchAt(account, selected, at, physical);
              if (reached.kind !== "complete") return reached;
              if (reached.value !== null) {
                const target = reached.value.target;
                const paid = admitOwnerIdentity({ kind: "summary", key: target }, account);
                if (paid !== null) return paid;
                matches = summaryDefinition(target, context) === definition;
              }
            }
          }
          if (!matches) {
            const invalid = report("producer-resolves", site, kind === "accessor" ? "An accessor result or boundary retains its actual role and MIR transfer."
              : "An iterator result or boundary retains its actual protocol role, MIR transfer and reached declaration.");
            if (invalid !== null) return invalid;
          }
        }
        identity = completionIdentity(at, exit, callee);
        if (definition !== null && !context.definitionExists(definition)) {
          { const stop = report("producer-resolves", site, "A direct call-result producer must retain its actual callee declaration."); if (stop !== null) return stop; }
        }
        if (previousFindings !== violations.length) break;
        const lookup = readCanonical();
        if (lookup !== null) return lookup;
        if (canonical === undefined || canonical === null) {
          if (producer.kind === "immutable-call-result") {
            const finding = report("producer-resolves", site, "An immutable call value requires its independently applied completion.");
            if (finding !== null) return finding;
          }
          break;
        }
        if (canonical === arena) break;
        const compare = chargeWork(account, 2);
        if (compare !== null) return compare;
        const expected = canonical.producers[index];
        if (expected === producer) break;
        let matches = false;
        if (expected?.kind === producer.kind && expected.id === index) {
          const qualified = chargeWork(account, 2);
          if (qualified !== null) return qualified;
          const position = expected.at;
          const expectedCallee = expected.callee;
          const expectedDefinition = expectedCallee.kind === "indirect" ? null : expectedCallee.definition;
          const width = chargeWork(account, at.body.length + position.body.length
            + (definition?.length ?? 0) + (expectedDefinition?.length ?? 0));
          if (width !== null) return width;
          if (callee.kind === "iterator" && expectedCallee.kind === "iterator") {
            const paid = chargeWork(account, 6);
            if (paid !== null) return paid;
          }
          matches = expected.exit === exit && expected.path === producer.path
            && position.body === at.body && position.node === at.node
            && expectedCallee.kind === kind && expectedDefinition === definition
            && (callee.kind !== "accessor" || expectedCallee.kind === "accessor"
              && callee.role === expectedCallee.role && callee.block === expectedCallee.block)
            && (callee.kind !== "iterator" || expectedCallee.kind === "iterator"
              && callee.block === expectedCallee.block && sameIteratorRole(callee.role, expectedCallee.role));
        }
        if (!matches) {
          const finding = report("producer-resolves", site, "A call value retains its actual selected call and completion in this relational arena.");
          if (finding !== null) return finding;
        }
        break;
      }
    }
    const key = encodeKey([producer.kind, producer.path, identity]);
    if (producers.has(key)) { const stop = report("producer-unique", site, "A producer identity and projection must identify exactly one arena row."); if (stop !== null) return stop; }
    producers.add(key);
    if (allocation === null || previousFindings !== violations.length) continue;
    const lookup = readCanonical();
    if (lookup !== null) return lookup;
    if (canonical === null || canonical === undefined || canonical === arena) continue;
    const row = chargeWork(account, 1);
    if (row !== null) return row;
    const expected = canonical.producers[index];
    if (expected === producer) continue;
    let matches = false;
    if (expected?.kind === "allocation" && Object.is(expected.id, index)) {
      const opening = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
      if (opening !== null) return opening;
      const occurrence = relationalSiteData(expected.at);
      matches = occurrence.length === allocation.length;
      for (let position = 0; matches && position < occurrence.length; position += 1) {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        const actual = allocation[position];
        const authorized = occurrence[position];
        if (typeof actual === "string" && typeof authorized === "string") {
          const width = chargeWork(account, actual.length + authorized.length);
          if (width !== null) return width;
        }
        matches = Object.is(actual, authorized);
      }
    }
    if (!matches) {
      const stop = report("producer-resolves", site, "An allocation producer retains its actual construction occurrence in this relational arena.");
      if (stop !== null) return stop;
    }
  }
  const lookup = readCanonical();
  if (lookup !== null) return lookup;
  if (canonical === null) {
    { const stop = report("cross-owner-qualified", ownerSite(owner), "The actual relational owner must resolve to its canonical arena."); if (stop !== null) return stop; }
  }
  const contextRows = arena.contexts;
  for (let index = 0; index < contextRows.length; index += 1) {
    const step = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
    if (step !== null) return step;
    const value = requirePresent(contextRows[index], missingRow);
    const site: FactsSite = { kind: "context", owner, context: value.id };
    if (value.id !== index || !validIndex(value.id, contextRows.length)) { const stop = report("context-id-dense", site, "Value-context IDs must equal their dense arena positions."); if (stop !== null) return stop; }
    if (value.receiver !== null && (!validIndex(value.receiver, arena.origins.length) || !Object.is(arena.origins[value.receiver]?.id, value.receiver))) {
      { const stop = report("origins-resolves", site, "A receiver origin must resolve in its own relational arena."); if (stop !== null) return stop; }
    }
    const arguments_ = value.arguments;
    for (let position = 0; position < arguments_.length; position += 1) {
      const step = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
      if (step !== null) return step;
      const argument = arguments_[position];
      if (argument?.kind === "omitted" && "origins" in argument || argument?.kind !== "omitted" && argument?.kind !== "provided") {
        const stop = report("context-arguments-total", site, "A parameter slot is either explicitly omitted or provided with actual origins.");
        if (stop !== null) return stop;
      } else if (argument.kind === "provided" &&
        (!validIndex(argument.origins, arena.origins.length) || !Object.is(arena.origins[argument.origins]?.id, argument.origins))) {
        { const stop = report("origins-resolves", site, "Every parameter-ordered argument must reference origins in its own arena."); if (stop !== null) return stop; }
      }
    }
    const expected = canonical?.contexts[index];
    if (canonical !== null && (expected === undefined || !Object.is(expected.id, value.id))) {
      { const stop = report("context-resolves", site, "A value context retains its actual canonical owner and local identity."); if (stop !== null) return stop; }
    }
    if (expected !== undefined && Object.is(expected.id, value.id) &&
      (expected.arguments.length !== arguments_.length ||
        (expected.receiver === null) !== (value.receiver === null))) {
      { const stop = report("context-arguments-total", site, "A value context retains every actual parameter and the actual receiver slot."); if (stop !== null) return stop; }
    }
    let argumentMismatch = false;
    if (expected !== undefined && Object.is(expected.id, value.id) && expected.arguments.length === arguments_.length &&
      (expected.receiver === null) === (value.receiver === null)) {
      argumentMismatch = expected.receiver !== value.receiver;
      if (!argumentMismatch) for (let position = 0; position < expected.arguments.length; position += 1) {
        const work = chargeWork(account, 1);
        if (work !== null) return work;
        const left = expected.arguments[position];
        const right = arguments_[position];
        if (left?.kind !== right?.kind || left?.kind === "provided" && right?.kind === "provided" && left.origins !== right.origins) {
          argumentMismatch = true;
          break;
        }
      }
    }
    if (argumentMismatch) {
      { const stop = report("origin-alternatives-correlated", site, "A value context retains its actual receiver and parameter origins without mixing alternatives."); if (stop !== null) return stop; }
    }
    let previousCapture: number | null = null;
    const captures = value.captures;
    for (let position = 0; position < captures.length; position += 1) {
      const step = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
      if (step !== null) return step;
      const capture = captures[position];
      if (capture === undefined) {
        const stop = report("capture-locations-exact", site, "A value context retains its dense capture vector.");
        if (stop !== null) return stop;
        continue;
      }
      const validSubject = "origins" in capture
        ? !("location" in capture) && !("cell" in capture) && validIndex(capture.origins, arena.origins.length)
          && Object.is(arena.origins[capture.origins]?.id, capture.origins)
        : validIndex(capture.location, arena.boundProducers.length) && Object.is(arena.boundProducers[capture.location]?.id, capture.location)
          && validIndex(capture.cell, arena.cells.length) && Object.is(arena.cells[capture.cell]?.id, capture.cell);
      if (!Number.isSafeInteger(capture.index) || capture.index < 0 || Object.is(capture.index, -0) || !validSubject ||
        previousCapture !== null && compareNumbers(previousCapture, capture.index) >= 0) {
        { const stop = report("capture-locations-exact", site, "Captures retain distinct ordered indices, bound value subjects and their actual separately supplied logical cells."); if (stop !== null) return stop; }
      }
      previousCapture = capture.index;
    }
    let captureMismatch = false;
    if (expected !== undefined && Object.is(expected.id, value.id)) {
      captureMismatch = expected.captures.length !== captures.length;
      if (!captureMismatch) for (let position = 0; position < expected.captures.length; position += 1) {
        const work = chargeWork(account, 1);
        if (work !== null) return work;
        const capture = expected.captures[position];
        const selected = captures[position];
        if (capture === undefined || selected === undefined || capture.index !== selected.index ||
          ("origins" in capture ? !("origins" in selected) || capture.origins !== selected.origins
            : "origins" in selected || capture.location !== selected.location || capture.cell !== selected.cell)) {
          captureMismatch = true;
          break;
        }
      }
    }
    if (captureMismatch) {
      { const stop = report("capture-locations-exact", site, "A capture vector retains actual storage locations rather than creation-time values."); if (stop !== null) return stop; }
    }
  }
  const alternatives = new Set<string>();
  const boundRows = arena.boundProducers;
  for (let index = 0; index < boundRows.length; index += 1) {
    const step = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
    if (step !== null) return step;
    const bound = requirePresent(boundRows[index], missingRow);
    const site: FactsSite = { kind: "bound-producer", owner, producer: bound.id };
    if (bound.id !== index || !validIndex(bound.id, boundRows.length)) { const stop = report("bound-producer-id-dense", site, "Bound-producer IDs must equal their dense arena positions."); if (stop !== null) return stop; }
    if (!validIndex(bound.producer, arena.producers.length) || !Object.is(arena.producers[bound.producer]?.id, bound.producer)) {
      { const stop = report("producer-resolves", site, "A bound alternative must reference an actual producer in its own arena."); if (stop !== null) return stop; }
    }
    if (!validIndex(bound.context, arena.contexts.length) || !Object.is(arena.contexts[bound.context]?.id, bound.context)) {
      { const stop = report("context-resolves", site, "A bound alternative must retain its actual value context in the same arena."); if (stop !== null) return stop; }
    }
    const boundSource = arena.producers[bound.producer];
    if (boundSource?.kind === "parameter" && arena.contexts[bound.context]?.arguments[boundSource.index]?.kind === "omitted") {
      const stop = report("context-arguments-total", site, "An omitted formal has no incoming caller value to bind.");
      if (stop !== null) return stop;
    }
    const bindings = bound.bindings;
    const identityStop = admitBindingIdentity(bindings, account);
    if (identityStop !== null) return identityStop;
    const key = encodeKey([bound.producer, bindingVectorData(bindings), bound.context]);
    const expected = canonical?.boundProducers[index];
    if (expected !== undefined) {
      const stop = admitBindingIdentity(expected.bindings, account);
      if (stop !== null) return stop;
    }
    if (alternatives.has(key) || canonical !== null && (expected === undefined || !Object.is(expected.id, bound.id) ||
      encodeKey([expected.producer, bindingVectorData(expected.bindings), expected.context]) !== key)) {
      { const stop = report("origin-alternatives-correlated", site, "Producer, complete type bindings and value context remain one canonical correlated alternative."); if (stop !== null) return stop; }
    }
    alternatives.add(key);
  }
  const originPayloads = new Set<string>();
  const originRows = arena.origins;
  for (let index = 0; index < originRows.length; index += 1) {
    const step = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
    if (step !== null) return step;
    const origins = requirePresent(originRows[index], missingRow);
    const site: FactsSite = { kind: "origins", owner, origins: origins.id };
    if (origins.id !== index || !validIndex(origins.id, originRows.length)) { const stop = report("origins-id-dense", site, "Origins IDs must equal their dense arena positions."); if (stop !== null) return stop; }
    let previous: number | null = null;
    const boundIds = origins.producers;
    for (let position = 0; position < boundIds.length; position += 1) {
      const step = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
      if (step !== null) return step;
      const bound = requirePresent(boundIds[position], missingRow);
      const alternative = validIndex(bound, arena.boundProducers.length) ? arena.boundProducers[bound] : undefined;
      if (alternative === undefined || !Object.is(alternative.id, bound)) {
        { const stop = report("bound-producer-resolves", site, "An origin alternative must reference an actual bound producer in its own arena."); if (stop !== null) return stop; }
      } else {
        const lookup = chargeWork(account, 1);
        if (lookup !== null) return lookup;
        const producer = validIndex(alternative.producer, arena.producers.length) ? arena.producers[alternative.producer] : undefined;
        if (producer?.kind === "local") {
          const stop = report("local-producer-location-only", site, "A local producer denotes a storage location, never an origin of a value.");
          if (stop !== null) return stop;
        }
      }
      if (previous !== null && compareNumbers(previous, bound) >= 0) {
        { const stop = report("origin-alternatives-order", site, "Origin alternatives must be distinct and ordered by canonical bound-producer identity."); if (stop !== null) return stop; }
      }
      previous = bound;
    }
    const kind = origins.kind;
    const boundaryIds = kind === "open" ? origins.boundaries : null;
    if (boundaryIds !== null) {
      if (boundaryIds.length === 0) {
        const stop = report("origin-alternatives-order", site, "Open Origins retain a nonempty canonical boundary set.");
        if (stop !== null) return stop;
      }
      let previousBoundary: number | null = null;
      for (let position = 0; position < boundaryIds.length; position += 1) {
        const step = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
        if (step !== null) return step;
        const boundary = requirePresent(boundaryIds[position], missingRow);
        if (!validIndex(boundary, arena.boundaries.length) || !Object.is(arena.boundaries[boundary]?.id, boundary)) {
          { const stop = report("boundary-resolves", site, "Every open-origin boundary must resolve in its own arena."); if (stop !== null) return stop; }
        }
        if (previousBoundary !== null && compareNumbers(previousBoundary, boundary) >= 0) {
          const stop = report("origin-alternatives-order", site, "Open-origin boundaries must be distinct and ordered by canonical boundary identity.");
          if (stop !== null) return stop;
        }
        previousBoundary = boundary;
      }
    }
    const payloadWork = chargeWork(account, 3 + boundIds.length + (boundaryIds?.length ?? 0));
    if (payloadWork !== null) return payloadWork;
    const payload = encodeKey([kind, boundIds, origins.includesAbsence, boundaryIds]);
    if (originPayloads.has(payload)) {
      const stop = report("origins-unique", site, "An Origins payload identifies exactly one row within its relational arena.");
      if (stop !== null) return stop;
    }
    originPayloads.add(payload);
  }
  const boundaryRows = arena.boundaries;
  for (let index = 0; index < boundaryRows.length; index += 1) {
    const step = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
    if (step !== null) return step;
    const boundary = requirePresent(boundaryRows[index], missingRow);
    const site: FactsSite = { kind: "boundary", owner, boundary: boundary.id };
    if (boundary.id !== index || !validIndex(boundary.id, boundaryRows.length)) { const stop = report("boundary-id-dense", site, "Boundary IDs must equal their dense arena positions."); if (stop !== null) return stop; }
    const work = chargeWork(account, 1);
    if (work !== null) return work;
    { const stop = checkSite(relationalSite(owner, boundary.at)); if (stop !== null) return stop; }
    if (!validIndex(boundary.subject, arena.producers.length) || !Object.is(arena.producers[boundary.subject]?.id, boundary.subject) ||
      boundary.owner !== null && (!validIndex(boundary.owner, arena.producers.length) || !Object.is(arena.producers[boundary.owner]?.id, boundary.owner))) {
      { const stop = report("producer-resolves", site, "A boundary retains its actual subject and optional mutation-owner producer."); if (stop !== null) return stop; }
    }
    const contextId = boundary.context;
    if (!validIndex(contextId, arena.contexts.length) || !Object.is(arena.contexts[contextId]?.id, contextId)) {
      { const stop = report("context-resolves", site, "A boundary retains its actual value context in the same arena."); if (stop !== null) return stop; }
    } else if (boundary.kind === "opaque-invocation" && arena.producers[boundary.subject]?.kind === "open-call-result") {
      const paid = chargeWork(account, 3);
      if (paid !== null) return paid;
      const stop = readCanonical();
      if (stop !== null) return stop;
      const expected = canonical?.boundaries[index];
      if (expected?.kind !== boundary.kind || expected.subject !== boundary.subject || !Object.is(expected.context, contextId)) {
        const finding = report("context-resolves", site, "An opaque call boundary retains its own invocation and its actual value context.");
        if (finding !== null) return finding;
      }
    }
  }
  return { kind: "complete", violations, codeValues };
};
