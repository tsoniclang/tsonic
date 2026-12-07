import type { Violation } from "../diag/contract.js";
import type { DataflowAccount, DataflowResult, DataflowStop } from "../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork } from "../dataflow/index.js";
import type { BoundProducerId, OriginsId } from "../ids/contract.js";
import type { Execution } from "../ir-types/contract.js";
import { bindingVectorKey, executionKey } from "../ir-types/index.js";
import type { MirBody, MirStatement, MirTerminator } from "../ir-mir/contract.js";
import { mirDispatchRoleOf } from "../ir-mir/index.js";
import type { FactsRule, FactsSite, FactsVerificationContext, MirPoint, RelationalArena, RelationalOwner,
  Producer, ProjectedCell, ProjectedCellOccurrence, ProjectedCellProof, RelationalSite, StableReference, Summary, SummaryWrite } from "./contract.js";
import { codeValueIdentity, collectStorageChecks, completionIdentity, nodeOwnedBy, producedValuePoint, readIteratorTransfer, receivedValuePoint, relationalSiteData, sameFieldProjection, validIndex } from "./verify-relations.js";
import { sameSource } from "./verify-position.js";
import { admitBindingIdentity, admitExecutionIdentity, admitSelectionIdentity, recordFinding, selectedMirBody } from "./verification.js";
import { admitSummaryIdentity, plainCallSummary, selectedBodySummary, summaryKey } from "./summary-key.js";
import type { MemberSelection } from "../ir-tir/contract.js";

export function verifyCells(arena: RelationalArena, owner: RelationalOwner,
  context: FactsVerificationContext, account: DataflowAccount): DataflowStop | {
    readonly kind: "complete";
    readonly violations: Violation<FactsRule, FactsSite>[];
    readonly projected: readonly ProjectedCellProof[] | null;
  } {
  const initial = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
  if (initial !== null) return initial;
  const violations: Violation<FactsRule, FactsSite>[] = [];
  const execution = owner.kind === "body" ? owner.execution : owner.key.kind === "body" ? owner.key.execution : null;
  if (execution !== null) {
    const stop = admitExecutionIdentity(execution, account);
    if (stop !== null) return stop;
  }
  const selectedKey = execution === null ? null : executionKey(execution);
  let proof: readonly ProjectedCellProof[] | null = null;
  if (context.projectedExitOf !== undefined) {
    const lookup = chargeWork(account, 1);
    if (lookup !== null) return lookup;
    proof = context.projectedExitOf(owner);
    const stopped = accountFailure(account);
    if (stopped !== null) return stopped;
  }
  let projectedIndex = 0;
  const cellSite = (cell: number): FactsSite => ({ kind: "cell", owner, cell });
  const bodies = new Map<string, MirBody | null>();
  const body = (selected: Execution): DataflowResult<MirBody | null> => {
    const stop = admitExecutionIdentity(selected, account);
    if (stop !== null) return stop;
    const key = executionKey(selected);
    if (selectedKey === null || key !== selectedKey) return { kind: "complete", value: null };
    const known = bodies.get(key);
    if (known !== undefined) return { kind: "complete", value: known };
    const selectedBody = selectedMirBody(selected, context, account);
    if (selectedBody.kind !== "complete") return selectedBody;
    const growth = chargeResultEntries(account, 1);
    if (growth !== null) return growth;
    bodies.set(key, selectedBody.value);
    return selectedBody;
  };
  const statement = (selected: Execution, point: MirPoint): DataflowResult<MirStatement | null> => {
    const selectedBody = body(selected);
    if (selectedBody.kind !== "complete") return selectedBody;
    const work = chargeWork(account, 1);
    if (work !== null) return work;
    const mir = selectedBody.value;
    const block = mir !== null && validIndex(point.block, mir.blocks.length) ? mir.blocks[point.block] : undefined;
    return { kind: "complete", value: block !== undefined && block.id === point.block && point.statement !== null
      && validIndex(point.statement, block.statements.length) ? block.statements[point.statement] ?? null : null };
  };
  const receiverProducer = (scope: RelationalArena, identity: BoundProducerId): boolean | DataflowStop => {
    const paid = chargeWork(account, 2);
    if (paid !== null) return paid;
    const bound = scope.boundProducers[identity];
    const producer = bound?.id === identity ? scope.producers[bound.producer] : undefined;
    return producer?.kind === "receiver" && producer.path === null;
  };
  const placedFormalField = (mir: MirBody, store: Extract<MirStatement, { readonly kind: "assign" }>, at: MirStatement["tir"],
    execution: Execution, member: MemberSelection): boolean | DataflowStop => {
    const initial = chargeWork(account, 2);
    if (initial !== null) return initial;
    const { value, tir: node } = store;
    if (node.body !== at.body || node.node !== at.node || value.kind !== "use" || mir.bindings.kind !== "instantiated") return false;
    const operand = value.operand;
    if (operand.kind !== "place") return false;
    const place = validIndex(operand.place, mir.places.length) ? mir.places[operand.place] : undefined;
    if (place?.id !== operand.place) return false;
    const base = place.base;
    if (base.kind !== "local") return false;
    const localRead = chargeWork(account, 1);
    if (localRead !== null) return localRead;
    const local = validIndex(base.local, mir.locals.length) ? mir.locals[base.local] : undefined;
    if (local?.id !== base.local) return false;
    const { role, source } = local;
    if (role.kind !== "parameter" || source === null) return false;
    const entered = chargeWork(account, 1);
    if (entered !== null) return entered;
    const tir = context.tirBody(execution.instance);
    const stopped = accountFailure(account);
    if (stopped !== null) return stopped;
    if (tir === null || tir.classReceiver === undefined || node.body !== tir.body || source.body !== tir.body) return false;
    const step = chargeWork(account, 1);
    if (step !== null) return step;
    const { index } = role;
    const params = tir.params;
    const formal = validIndex(index, params.length) ? params[index] : undefined;
    if (formal?.id !== node.node) return false;
    const selected = chargeWork(account, 2);
    if (selected !== null) return selected;
    const phase = formal.tsonic;
    const name = formal.name;
    const formalLocal = phase.local;
    if (phase.receiverField === undefined || formalLocal?.body !== node.body || formalLocal.local !== source.local
      || name.kind !== "Identifier") return false;
    const spelling = name.text;
    const admitted = admitBindingIdentity(mir.bindings.bindings, account) ?? admitSelectionIdentity(member, account)
      ?? chargeWork(account, spelling.length + phase.declaration.length);
    if (admitted !== null) return admitted;
    const { decision } = member;
    const { key, location, origins, selectedDeclarations, primary } = decision;
    const origin = origins.length === 1 ? origins[0] : undefined;
    return key.kind === "text" && key.value === spelling && primary === phase.declaration
      && selectedDeclarations.length === 1 && selectedDeclarations[0] === primary && origin?.kind === "declared" && origin.declaration === primary
      && location.kind === "data" && location.receiver === "by-reference" && location.check.kind === "none"
      && (decision.read === null || decision.read === phase.storage) && decision.write === phase.storage
      && decision.getter === null && decision.setter === null
      && member.getter === null && member.setter === null && bindingVectorKey(decision.bindings) === bindingVectorKey(mir.bindings.bindings);
  };
  let completedArena: RelationalArena | null | undefined;
  const resultAnchor = (id: OriginsId): DataflowResult<readonly BoundProducerId[] | null> => {
    if (completedArena === undefined) {
      const lookup = chargeWork(account, 1);
      if (lookup !== null) return lookup;
      completedArena = context.arenaOf(owner);
      const stopped = accountFailure(account);
      if (stopped !== null) return stopped;
    }
    const read = chargeWork(account, 2);
    if (read !== null) return read;
    const actual = validIndex(id, arena.origins.length) ? arena.origins[id] : undefined;
    const expected = completedArena !== null && validIndex(id, completedArena.origins.length) ? completedArena.origins[id] : undefined;
    if (actual?.id !== id || actual.kind !== "complete" || actual.includesAbsence) return { kind: "complete", value: null };
    const producers = actual.producers;
    if (producers.length === 0) return { kind: "complete", value: null };
    if (actual === expected) return { kind: "complete", value: producers };
    if (expected?.id !== id || expected.kind !== "complete" || expected.includesAbsence) return { kind: "complete", value: null };
    const independent = expected.producers;
    if (producers.length !== independent.length) return { kind: "complete", value: null };
    for (let index = 0; index < independent.length; index += 1) {
      const work = chargeWork(account, 2);
      if (work !== null) return work;
      const expectedProducer = independent[index];
      if (expectedProducer === undefined || producers[index] !== expectedProducer) return { kind: "complete", value: null };
    }
    return { kind: "complete", value: producers };
  };
  const anchorMatches = (anchor: ProjectedCell["anchor"], matches: (producer: BoundProducerId) => boolean | DataflowStop): boolean | DataflowStop => {
    if (anchor.kind === "held") return matches(anchor.producer);
    const anchored = resultAnchor(anchor.value);
    if (anchored.kind !== "complete") return anchored;
    const producers = anchored.value;
    if (producers === null) return false;
    for (let index = 0; index < producers.length; index += 1) {
      const work = chargeWork(account, 1);
      if (work !== null) return work;
      const producer = producers[index];
      if (producer === undefined) return false;
      const sameProducer = matches(producer);
      if (sameProducer !== false) return sameProducer;
    }
    return false;
  };
  const heldCallReceiver = (role: ProjectedCell, call: Extract<MirTerminator, { readonly kind: "call" }>, mir: MirBody,
    returns: boolean): boolean | DataflowStop => {
    const callee = call.callee;
    if (call.receiver?.kind !== "place" || callee.kind !== "construction" && callee.kind !== "body" && mirDispatchRoleOf(callee) === null
      || role.anchor.kind === "completion" && role.anchor.exit === "return" && !returns) return false;
    const physical = call.receiver.place;
    const paid = chargeWork(account, 2);
    if (paid !== null) return paid;
    const place = mir.places[call.receiver.place];
    const local = place?.base.kind === "local" ? mir.locals[place.base.local] : undefined;
    const localRole = local?.role.kind;
    if (localRole !== "receiver" && (localRole !== "temporary" || callee.kind === "body")) return false;
    return anchorMatches(role.anchor, identity => {
      const read = chargeWork(account, 2);
      if (read !== null) return read;
      const bound = validIndex(identity, arena.boundProducers.length) ? arena.boundProducers[identity] : undefined;
      const producer = bound?.id === identity ? arena.producers[bound.producer] : undefined;
      if (localRole === "receiver") return role.anchor.kind === "held" && producer?.kind === "receiver" && producer.path === null;
      const allocation = producer?.kind === "allocation" && producer.at.kind === "node" && producer.at.node.kind === "body"
        ? producer.at.node.value : null;
      if (call.callee.kind === "construction") return producer?.path === null && allocation?.body === call.tir.body && allocation.node === call.tir.node;
      const origin = allocation ?? (producer?.kind === "created-call-result" && producer.exit === "return" ? producer.at : null);
      if (producer?.path !== null || origin?.body !== call.tir.body) return false;
      for (const block of mir.blocks) {
        const work = chargeWork(account, 1);
        if (work !== null) return work;
        const selected = block.terminator;
        if (selected.kind !== "call" && selected.kind !== "class-allocate") continue;
        if ((allocation === null) === (selected.kind === "call") && selected.destination === physical
          && selected.tir.body === origin.body && selected.tir.node === origin.node) return true;
      }
      return false;
    });
  };
  const verifyProjected = (role: ProjectedCell, occurrence: ProjectedCellOccurrence): boolean | DataflowStop => {
    const selected = body(occurrence.execution);
    if (selected.kind !== "complete") return selected;
    const paid = chargeWork(account, 4);
    if (paid !== null) return paid;
    const mir = selected.value;
    const { point, source } = occurrence;
    const projection = validIndex(role.path, arena.projections.length) ? arena.projections[role.path] : undefined;
    const block = mir !== null && validIndex(point.block, mir.blocks.length) ? mir.blocks[point.block] : undefined;
    if (projection?.id !== role.path || projection.parent !== null || projection.projection.kind !== "field"
      || mir === null || block?.id !== point.block) return false;
    const member = projection.projection.member;
    if (source.kind === "write") {
      const actual = point.statement !== null && validIndex(point.statement, block.statements.length) ? block.statements[point.statement] : undefined;
      if (actual?.kind !== "assign" || actual.place !== source.place) return false;
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      const place = validIndex(source.place, mir.places.length) ? mir.places[source.place] : undefined;
      if (place?.id !== source.place || place.base.kind !== "place" || member.decision.write !== place.storage) return false;
      const projected = place.base.projection;
      let field: boolean | DataflowStop = false;
      if (projected.kind === "field") field = sameFieldProjection(member, projected.member, account);
      else if (projected.kind === "initialization-field" && projected.placement === "formal" && role.anchor.kind === "held") {
        const at = place.base.tir;
        if (projected.field.node === at.node && projected.field.owner === member.decision.primary)
          field = placedFormalField(mir, actual, at, occurrence.execution, member);
      }
      if (field !== true) return field;
      if (role.anchor.kind === "held") return receiverProducer(arena, role.anchor.producer);
      const anchor = resultAnchor(role.anchor.value);
      return anchor.kind === "complete" ? anchor.value !== null : anchor;
    }
    if (point.statement !== null) return false;
    const call = block.terminator;
    if (call.kind !== "call" || source.kind === "initializer" && call.destination === null && call.callee.kind !== "construction" && call.callee.kind !== "virtual"
      && (call.callee.kind !== "body" || call.receiver === null)) return false;
    const placement = call.callee.kind === "construction"
      ? context.entryPlacementAt(account, occurrence.execution, call.tir, call.callee.execution) : null;
    if (placement !== null && placement.kind !== "complete") return placement;
    const actual = call.callee.kind === "construction" ? selectedBodySummary(placement?.value ?? call.callee.execution, context, account)
      : plainCallSummary(call, context, account, occurrence.execution);
    if (actual.kind !== "complete") return actual;
    if (actual.value === null || !actual.value.returns && !actual.value.unwinds) return false;
    const chosen = admitSummaryIdentity(source.summary, account) ?? chargeWork(account, 4);
    if (chosen !== null) return chosen;
    if (summaryKey(actual.value.key) !== summaryKey(source.summary)) return false;
    if (source.kind === "initializer") {
      if (!actual.value.returns || call.callee.kind !== "construction" || call.destination !== source.place || call.receiver?.kind !== "place")
        return false;
      const place = mir.places[source.place];
      const base = place?.base;
      const binding = call.callee.execution.instance.bindings;
      const signature = context.types.signatures[actual.value.signature];
      if (place?.id !== source.place || base?.kind !== "place" || base.place !== call.receiver.place || base.projection.kind !== "initialization-field"
        || base.projection.placement !== call.callee.placement || member.decision.primary !== base.projection.field.owner
        || member.decision.write !== place.storage || signature?.result !== place.storage || binding.kind !== "instantiated") return false;
      const qualified = admitBindingIdentity(binding.bindings, account) ?? admitSelectionIdentity(member, account);
      if (qualified !== null) return qualified;
      if (bindingVectorKey(binding.bindings) !== bindingVectorKey(member.decision.bindings)) return false;
      return heldCallReceiver(role, call, mir, actual.value.returns);
    }
    const cells = actual.value.arena.cells;
    const sourceCell = validIndex(source.cell, cells.length) ? cells[source.cell] : undefined;
    if (sourceCell?.id !== source.cell || sourceCell.role.kind !== "projected") return false;
    const path = actual.value.arena.projections[sourceCell.role.path];
    if (path?.id !== sourceCell.role.path || path.parent !== null || path.projection.kind !== "field") return false;
    const same = sameFieldProjection(member, path.projection.member, account);
    if (same !== true) return same;
    if (sourceCell.role.anchor.kind === "held") {
      const selected = receiverProducer(actual.value.arena, sourceCell.role.anchor.producer);
      if (selected !== true) return selected;
      return heldCallReceiver(role, call, mir, actual.value.returns);
    }
    const { exit, value } = sourceCell.role.anchor;
    if (exit === "return" ? !actual.value.returns || value !== actual.value.result || call.destination === null
      : !actual.value.unwinds || value !== actual.value.thrown || call.unwind.kind === "abort") return false;
    return anchorMatches(role.anchor, identity => {
      const work = chargeWork(account, 2);
      if (work !== null) return work;
      const bound = validIndex(identity, arena.boundProducers.length) ? arena.boundProducers[identity] : undefined;
      const producer = bound?.id === identity ? arena.producers[bound.producer] : undefined;
      return producer?.kind === "created-call-result" && producer.exit === exit
        && producer.path === null && producer.at.body === call.tir.body && producer.at.node === call.tir.node;
    });
  };
  for (let index = 0; index < arena.cells.length; index += 1) {
    const step = chargeWork(account, 1);
    if (step !== null) return step;
    const cell = arena.cells[index];
    const site = cellSite(index);
    const report = (rule: FactsRule, text: string): DataflowStop | null => recordFinding(account, violations, "last", rule, site, text);
    if (cell === undefined || !Object.is(cell.id, index)) {
      const stop = report("cell-id-dense", "Logical cell IDs equal their dense positions in this exact arena.");
      if (stop !== null) return stop;
      if (cell === undefined) continue;
    }
    const checkSite = (at: RelationalSite): DataflowStop | null => {
      const work = chargeWork(account, 1);
      if (work !== null) return work;
      if (at.kind === "node") return !context.nodeExists(at.node) || !nodeOwnedBy(owner, at.node, context)
        ? report("cell-occurrence-resolves", "A cell retains its actual qualified declaration/source occurrence.") : null;
      const count = context.declaredSiteCount(at.identity);
      return !context.libraryExportExists(at.identity) || count === null || !validIndex(at.site, count)
        ? report("cell-occurrence-resolves", "A declared cell retains an actual admitted native logical site.") : null;
    };
    const occurrence = cell.occurrence;
    const role = cell.role;
    if (role.kind === "projected" || occurrence.kind === "projected") {
      const paid = chargeWork(account, 3);
      if (paid !== null) return paid;
      const expected = proof?.[projectedIndex];
      projectedIndex += 1;
      let exact = false;
      if (expected?.row.id === index && role.kind === "projected" && occurrence.kind === "projected" && cell.lifetimes.length === 0) {
        const { role: expectedRole, occurrence: expectedOccurrence } = expected.row;
        const identity = admitExecutionIdentity(expectedOccurrence.execution, account);
        if (identity !== null) return identity;
        const anchor = role.anchor.kind === "held" ? expectedRole.anchor.kind === "held" && expectedRole.anchor.producer === role.anchor.producer
          : expectedRole.anchor.kind === "completion" && expectedRole.anchor.exit === role.anchor.exit && expectedRole.anchor.value === role.anchor.value;
        const selectedSource = occurrence.source;
        const originalSource = expectedOccurrence.source;
        let source = selectedSource.kind === "application"
          ? originalSource.kind === "application" && originalSource.cell === selectedSource.cell
          : originalSource.kind !== "application" && selectedSource.kind === originalSource.kind && originalSource.place === selectedSource.place;
        if (source && selectedSource.kind !== "write" && originalSource.kind !== "write") {
          const keys = admitSummaryIdentity(originalSource.summary, account) ?? admitSummaryIdentity(selectedSource.summary, account);
          if (keys !== null) return keys;
          source = summaryKey(originalSource.summary) === summaryKey(selectedSource.summary);
        }
        exact = anchor && source && role.path === expectedRole.path && occurrence.point.block === expectedOccurrence.point.block
          && occurrence.point.statement === expectedOccurrence.point.statement && executionKey(expectedOccurrence.execution) === selectedKey;
        if (exact) {
          const actual = verifyProjected(role, occurrence);
          if (typeof actual !== "boolean") return actual;
          exact = actual;
        }
      }
      if (!exact) {
        const stop = report("cell-occurrence-resolves", "A projected cell retains its independent completed binding and actual qualified store or application.");
        if (stop !== null) return stop;
      }
      continue;
    }
    if (role.kind === "static") {
      let matches = false;
      if (occurrence.kind === "declared" && occurrence.at.kind === "node") {
        const admission = chargeWork(account, 1 + role.declaration.definition.length);
        if (admission !== null) return admission;
        const declaration = context.declarationSourceOf(role.declaration.definition);
        const lookupStop = accountFailure(account);
        if (lookupStop !== null) return lookupStop;
        if (declaration !== null) {
          const equal = sameSource(occurrence.at.node, declaration, account);
          if (equal.kind !== "complete") return equal;
          if (equal.value) {
            const read = chargeWork(account, 1);
            if (read !== null) return read;
            matches = context.nodeExists(declaration);
            const nodeStop = accountFailure(account);
            if (nodeStop !== null) return nodeStop;
          }
        }
      }
      if (!matches) {
        const stop = report("cell-occurrence-resolves", "A static cell retains the exact source occurrence of its qualified declaration.");
        if (stop !== null) return stop;
      }
    } else if (occurrence.kind === "declared") {
      const stop = checkSite(occurrence.at);
      if (stop !== null) return stop;
    } else if (occurrence.kind === "entry") {
      const selected = body(occurrence.execution);
      if (selected.kind !== "complete") return selected;
      const mir = selected.value;
      const local = mir !== null && validIndex(occurrence.local, mir.locals.length) ? mir.locals[occurrence.local] : undefined;
      if (local === undefined || !Object.is(local.id, occurrence.local)
        || local.role.kind !== "receiver" && local.role.kind !== "parameter" && local.role.kind !== "capture") {
        const stop = report("cell-occurrence-resolves", "An entry cell retains its real selected execution and incoming MIR local.");
        if (stop !== null) return stop;
      }
    } else {
      const selected = statement(occurrence.execution, occurrence.point);
      if (selected.kind !== "complete") return selected;
      if (selected.value === null || selected.value.kind !== "assign" && selected.value.kind !== "storage-live") {
        const stop = report("cell-occurrence-resolves", "A cell-producing statement is an actual assignment or storage-live position, never a terminator.");
        if (stop !== null) return stop;
      }
    }
    for (const marker of cell.lifetimes) {
      const work = chargeWork(account, 1);
      if (work !== null) return work;
      const selected = statement(marker.execution, marker.point);
      if (selected.kind !== "complete") return selected;
      const actual = selected.value;
      if (actual === null || actual.kind !== (marker.kind === "live" ? "storage-live" : "storage-dead")
        || !Object.is(actual.local, marker.local)) {
        const stop = report("cell-occurrence-resolves", "A lifetime witness retains the exact reached storage marker and local, not a dynamic lifetime identity.");
        if (stop !== null) return stop;
      }
    }
    const stable = (reference: StableReference): DataflowStop | null => {
      const work = chargeWork(account, 1);
      if (work !== null) return work;
      if (reference.kind === "static") return !context.definitionExists(reference.declaration.definition)
        ? report("cell-role-resolves", "A static cell retains its actual qualified declaration.") : null;
      if (reference.kind === "local") {
        const selected: DataflowResult<MirBody | null> = execution === null ? { kind: "complete", value: null } : body(execution);
        if (selected.kind !== "complete") return selected;
        const mir = selected.value;
        return mir === null || !validIndex(reference.local, mir.locals.length) || mir.locals[reference.local]?.id !== reference.local
          ? report("cell-role-resolves", "A local cell retains an actual local of its owning execution.") : null;
      }
      const readyBody = execution === null ? null : context.tirBody(execution.instance);
      const signature = owner.kind === "summary" && owner.key.kind === "declared"
        ? context.signatureIdOf(owner.key.execution.request) : readyBody?.signature ?? null;
      const selected = signature === null || !validIndex(signature, context.types.signatures.length) ? undefined : context.types.signatures[signature];
      let present: boolean;
      if (reference.kind === "parameter") present = selected !== undefined && validIndex(reference.index, selected.parameters.length);
      else if (reference.kind === "receiver" && selected?.receiver != null) present = true;
      else if (owner.kind === "summary" && owner.key.kind === "declared") {
        const read = chargeWork(account, 2) ?? admitSummaryIdentity(owner.key, account);
        if (read !== null) return read;
        const slots = context.declaredInputsOf(owner.key);
        present = slots !== null && (reference.kind === "capture" ? validIndex(reference.index, slots.captures)
          : selected !== undefined && slots.implicitReceiver);
      } else {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        if (reference.kind === "capture") {
          if (readyBody?.captures[reference.index]?.capture === "captured-value")
            return report("cell-role-resolves", "A copied capture has no incoming caller cell.");
          const count = owner.kind === "summary" && owner.key.kind === "body" ? context.captureCount(owner.key) : readyBody?.captures.length;
          present = validIndex(reference.index, count ?? 0);
        } else present = selected !== undefined && readyBody?.classReceiver != null;
      }
      return present ? null : report("cell-role-resolves", "A formal cell retains the actual receiver, parameter or capture inventory.");
    };
    if (role.kind === "created") {
      if (role.anchor.kind !== "result") {
        const stop = stable(role.anchor);
        if (stop !== null) return stop;
      }
      switch (role.slot.kind) {
        case "local":
          if (!context.localExists(role.slot.local)) {
            const stop = report("cell-role-resolves", "A created local slot retains its actual qualified source local.");
            if (stop !== null) return stop;
          }
          break;
        case "capture":
          if (!validIndex(role.slot.path, arena.projections.length) || !Number.isSafeInteger(role.slot.index)
            || role.slot.index < 0 || Object.is(role.slot.index, -0)) {
            const stop = report("cell-role-resolves", "A created capture slot retains an actual projection and nonnegative slot index.");
            if (stop !== null) return stop;
          }
          break;
        case "field": {
          const stop = collectStorageChecks(role.slot.member, site, context, violations, account);
          if (stop !== null) return stop;
          break;
        }
        case "entity": break;
      }
    } else if (role.kind !== "detached") {
      const stop = stable(role);
      if (stop !== null) return stop;
    }
  }
  if (proof !== null && projectedIndex !== proof.length) {
    const stopped = recordFinding(account, violations, "last", "cell-role-resolves", cellSite(0),
      "The projected-cell inventory equals the actual completed execution's retained bindings.");
    if (stopped !== null) return stopped;
  }
  return { kind: "complete", violations, projected: proof };
}

type ProducerPart = number | string | null;
type ProducerValue = ProducerPart | readonly ProducerPart[];

function producerValue(account: DataflowAccount, producer: Producer): DataflowResult<ProducerValue> {
  switch (producer.kind) {
    case "receiver": return { kind: "complete", value: null };
    case "immutable-string": {
      const read = chargeWork(account, 1);
      return read ?? { kind: "complete", value: producer.text };
    }
    case "capture": case "parameter": {
      const read = chargeWork(account, 1);
      return read ?? { kind: "complete", value: producer.index };
    }
    case "shared": {
      const read = chargeWork(account, 1);
      return read ?? { kind: "complete", value: producer.definition };
    }
    case "code-value": return codeValueIdentity(account, producer);
    case "immutable-operation-result": case "handle-formation": return producedValuePoint(account, producer);
    case "returned-handle": return receivedValuePoint(account, producer);
    case "allocation": case "cell-content": case "local": case "created-call-result": case "immutable-call-result":
    case "open-call-result": case "suspension-input": {
      const read = chargeWork(account, 2) ?? chargeResultEntries(account, 1);
      if (read !== null) return read;
      if (producer.kind === "allocation") return { kind: "complete", value: relationalSiteData(producer.at) };
      if (producer.kind === "cell-content") return { kind: "complete", value: [producer.cell, producer.phase] };
      if (producer.kind === "local") {
        const local = producer.local;
        return { kind: "complete", value: [local.body, local.local] };
      }
      const at = producer.at;
      if (producer.kind === "suspension-input") {
        const paid = chargeWork(account, 1);
        return paid ?? { kind: "complete", value: [at.body, at.node, producer.block, producer.channel] };
      }
      const source = producer.callee;
      const callee = source.kind === "iterator" ? readIteratorTransfer(account, source) : source;
      if (callee.kind === "resource-limit" || callee.kind === "refused") return callee;
      if (callee.kind === "accessor") {
        const paid = chargeWork(account, 2);
        if (paid !== null) return paid;
      }
      return { kind: "complete", value: completionIdentity(at, producer.exit, callee) };
    }
  }
}

function sameProducerValue(account: DataflowAccount, left: ProducerValue, right: ProducerValue): boolean | DataflowStop {
  const compare = (actual: ProducerPart | undefined, expected: ProducerPart | undefined): boolean | DataflowStop => {
    if (typeof actual === "string" && typeof expected === "string") {
      const width = chargeWork(account, actual.length + expected.length);
      if (width !== null) return width;
    }
    return actual !== undefined && Object.is(actual, expected);
  };
  if (left === null || typeof left !== "object")
    return right === null || typeof right !== "object" ? compare(left, right) : false;
  if (right === null || typeof right !== "object" || left.length !== right.length) return false;
  for (let index = 0; index < left.length; index += 1) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const same = compare(left[index], right[index]);
    if (same !== true) return same;
  }
  return true;
}

function sameProjectedProducer(account: DataflowAccount, actual: RelationalArena, canonical: RelationalArena,
  id: BoundProducerId): boolean | DataflowStop {
  const opening = chargeWork(account, 2);
  if (opening !== null) return opening;
  const left = actual.boundProducers[id];
  const right = canonical.boundProducers[id];
  if (left?.id !== id || right?.id !== id || left.producer !== right.producer) return false;
  const read = chargeWork(account, 2);
  if (read !== null) return read;
  const offered = actual.producers[left.producer];
  const expected = canonical.producers[right.producer];
  if (offered?.id !== left.producer || expected?.id !== right.producer) return false;
  if (offered === expected) return true;
  if (offered.kind !== expected.kind || offered.path !== expected.path) return false;
  const first = producerValue(account, offered);
  if (first.kind !== "complete") return first;
  const second = producerValue(account, expected);
  if (second.kind !== "complete") return second;
  return sameProducerValue(account, first.value, second.value);
}

export function verifyProjectedCellContents(arena: RelationalArena, owner: RelationalOwner,
  completed: readonly ProjectedCellProof[] | null, onReturn: readonly SummaryWrite[], onUnwind: readonly SummaryWrite[],
  result: Pick<Summary, "result" | "thrown" | "completionCells" | "returns" | "unwinds"> | null, violations: Violation<FactsRule, FactsSite>[],
  context: FactsVerificationContext, account: DataflowAccount): DataflowStop | null {
  if (completed !== null && completed.length !== 0) {
    const cellSite = (cell: number): FactsSite => ({ kind: "cell", owner, cell });
    let canonical: RelationalArena | null | undefined;
    const matchesValue = (id: OriginsId): boolean | DataflowStop => {
      if (!validIndex(id, arena.origins.length)) return false;
      if (canonical === undefined) {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        canonical = context.arenaOf(owner);
        const cut = accountFailure(account);
        if (cut !== null) return cut;
      }
      const read = chargeWork(account, 2);
      if (read !== null) return read;
      const independent = canonical;
      const expected = independent?.origins[id];
      const actual = arena.origins[id];
      if (independent === null || independent === undefined || actual?.id !== id || expected?.id !== id) return false;
      if (arena === independent) return true;
      if (actual.kind !== expected.kind || actual.includesAbsence !== expected.includesAbsence
        || actual.producers.length !== expected.producers.length) return false;
      const compare = (left: readonly number[], right: readonly number[]): boolean | DataflowStop => {
        if (left.length !== right.length) return false;
        for (let position = 0; position < left.length; position += 1) {
          const work = chargeWork(account, 2);
          if (work !== null) return work;
          const admitted = left[position];
          if (admitted === undefined || admitted !== right[position]) return false;
        }
        return true;
      };
      for (let index = 0; index < actual.producers.length; index += 1) {
        const read = chargeWork(account, 2);
        if (read !== null) return read;
        const offered = actual.producers[index];
        if (offered === undefined || offered !== expected.producers[index]) return false;
        const same = sameProjectedProducer(account, arena, independent, offered);
        if (same !== true) return same;
      }
      return actual.kind !== "open" || expected.kind !== "open" ? true : compare(actual.boundaries, expected.boundaries);
    };
    const checkExit = (rows: readonly SummaryWrite[], exit: "onReturn" | "onUnwind"): DataflowStop | null => {
      let position = 0;
      const advance = (target: number): DataflowStop | null => {
        while (position < completed.length) {
          const work = chargeWork(account, 1);
          if (work !== null) return work;
          const expected = completed[position];
          if (expected === undefined || expected.row.id >= target) break;
          position += 1;
          if (expected[exit] !== null) {
            const stop = recordFinding(account, violations, "last", "cell-role-resolves", cellSite(expected.row.id),
              "Each completed projected content is present on its exact finite exit.");
            if (stop !== null) return stop;
          }
        }
        return null;
      };
      for (let index = 0; index < rows.length; index += 1) {
        const work = chargeWork(account, 2);
        if (work !== null) return work;
        const row = rows[index];
        if (row === undefined) continue;
        const missing = advance(row.target);
        if (missing !== null) return missing;
        const expected = completed[position];
        if (expected?.row.id !== row.target && arena.cells[row.target]?.role.kind !== "projected") continue;
        if (expected?.row.id === row.target) position += 1;
        const actual = expected?.row.id === row.target && expected[exit] === row.value ? matchesValue(row.value) : false;
        if (typeof actual !== "boolean") return actual;
        if (!actual) {
          const stop = recordFinding(account, violations, "last", "cell-role-resolves", cellSite(row.target),
            "A projected exit content retains its independent selected value on the applicable finite exit only.");
          if (stop !== null) return stop;
        }
      }
      return advance(Infinity);
    };
    const stop = checkExit(onReturn, "onReturn") ?? checkExit(onUnwind, "onUnwind");
    if (stop !== null) return stop;
    if (result !== null) {
      const open = chargeWork(account, 3);
      if (open !== null) return open;
      const { completionCells } = result;
      let position = 0;
      for (let index = 0; index < completed.length; index += 1) {
        const work = chargeWork(account, 2);
        if (work !== null) return work;
        const expected = completed[index];
        if (expected?.row.role.anchor.kind !== "completion") continue;
        const actual = completionCells[position];
        position += 1;
        const { exit, value } = expected.row.role.anchor;
        const offered = exit === "return" ? result.returns && result.result === value : result.unwinds && result.thrown === value;
        if (!offered || actual?.cell !== expected.row.id || actual.exit !== exit
          || actual.path !== expected.row.role.path || actual.value !== value) {
          const stop = recordFinding(account, violations, "last", "cell-role-resolves", cellSite(expected.row.id),
            "The projected completion binding names the exact exit, value, cell and relative field path.");
          if (stop !== null) return stop;
        }
      }
      for (; position < completionCells.length; position += 1) {
        const work = chargeWork(account, 1);
        if (work !== null) return work;
        const row = completionCells[position];
        if (row !== undefined && arena.cells[row.cell]?.role.kind === "projected") {
          const stop = recordFinding(account, violations, "last", "cell-role-resolves", cellSite(row.cell),
            "A projected binding cannot be duplicated or added outside its independent completion.");
          if (stop !== null) return stop;
        }
      }
    }
  }
  return null;
}
