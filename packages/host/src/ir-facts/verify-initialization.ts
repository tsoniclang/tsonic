import type { DataflowResult, DataflowStop } from "../dataflow/contract.js";
import { chargeResultEntries, chargeWork, refuseAccount } from "../dataflow/index.js";
import type { Violation } from "../diag/contract.js";
import type { BlockId } from "../ids/contract.js";
import type { MirBody, MirTerminator } from "../ir-mir/contract.js";
import { hasMirValueReadAt, mirDispatchRoleOf } from "../ir-mir/index.js";
import type { ConditionLimits, ExecutionValues, FactsSite, FactsVerification, FactsVerificationContext, HandleDriveWitness,
  Condition, Summary, SummaryRule, SummaryVerificationResources } from "./contract.js";
import type { InitializationPoint, SummaryPosition } from "./initialization-data.js";
import { compareAlternatives, validateCondition } from "./conditions.js";
import { executionInput, matchesAppliedField, matchesDeferredNeed, matchesDirectInput, matchesReceivedCell, matchesReceivedField } from "./verify-field-input.js";
import type { ReadFieldValues } from "./verify-field-input.js";
import { boundCallSummary, plainCallSummary, selectedBodySummary, summaryKey } from "./summary-key.js";
import { handleTargetAt, nodeOwnedBy, ownerKey, receivedComputation, sameFieldProjection, validIndex } from "./verify-relations.js";
import { admitOwnerIdentity, readSuspensionEvidence, recordFinding } from "./verification.js";
import { resolveSummaryPosition, sameSource, sameSubject, sameSummary, subjectProducer } from "./verify-position.js";

function compareConditions(first: Condition, second: Condition,
  limits: ConditionLimits): DataflowResult<number> {
  const stop = chargeWork(limits.account, 1);
  if (stop !== null) return stop;
  const right = second.alternatives[Symbol.iterator]();
  for (const leftRow of first.alternatives) {
    const work = chargeWork(limits.account, 1);
    if (work !== null) return work;
    const rightRow = right.next();
    if (rightRow.done) return { kind: "complete", value: 1 };
    const order = compareAlternatives(leftRow, rightRow.value, limits);
    if (order.kind !== "complete" || order.value !== 0) return order;
  }
  return { kind: "complete", value: first.alternatives.length - second.alternatives.length };
}

function witnessExists(requirement: Extract<InitializationPoint, { kind: "need" | "field-need" }>, summary: Summary,
  context: FactsVerificationContext, resources: SummaryVerificationResources, mir: MirBody | null, readValues: ReadFieldValues): DataflowResult<boolean> {
  const { account } = resources;
  const { witness, kind } = requirement;
  const start = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
  if (start !== null) return start;
  if (!context.nodeExists(witness.read)) return { kind: "complete", value: false };
  if (witness.via.length === 0) {
    const stop = admitOwnerIdentity({ kind: "summary", key: summary.key }, account);
    return stop === null ? { kind: "complete", value: nodeOwnedBy({ kind: "summary", key: summary.key }, witness.read, context) } : stop;
  }
  const visited = new Map<string, Set<number>>();
  let direct: Summary | null = null;
  let directRow = -1;
  for (let index = 0; index < witness.via.length; index += 1) {
    const step = chargeWork(account, 1);
    if (step !== null) return step;
    const selected = witness.via[index];
    if (selected === undefined) return { kind: "complete", value: false };
    const admission = admitOwnerIdentity({ kind: "summary", key: selected.key }, account);
    if (admission !== null) return admission;
    const key = summaryKey(selected.key);
    let rows = visited.get(key);
    if (rows !== undefined && rows.has(selected.row)) return { kind: "complete", value: false };
    const growth = chargeResultEntries(account, rows === undefined ? 2 : 1);
    if (growth !== null) return growth;
    if (rows === undefined) { rows = new Set(); visited.set(key, rows); }
    rows.add(selected.row);
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const source = context.summaryOf(selected.key);
    if (source === null) return { kind: "complete", value: false };
    const exact = sameSummary(source.key, selected.key, account);
    if (exact.kind !== "complete" || !exact.value) return exact;
    if (index === 0) { direct = source; directRow = selected.row; }
    const lookup = chargeWork(account, 1);
    if (lookup !== null) return lookup;
    const row = validIndex(selected.row, source.initialization.rows.length) ? source.initialization.rows[selected.row] : undefined;
    const point = row !== undefined && validIndex(row.point, source.initialization.points.length)
      ? source.initialization.points[row.point] : undefined;
    if (kind === "field-need" && point?.kind === "drive-field-need" || kind === "need" && point?.kind === "drive-cell-need") {
      if (index !== witness.via.length - 1 || row?.cell !== null || row.condition !== 0 || source.key.kind !== "body"
        || point.handle.owner.kind !== "summary") return { kind: "complete", value: false };
      const same = sameSource(witness.read, point.read, account);
      if (same.kind !== "complete" || !same.value) return same;
      const owner = sameSummary(point.handle.owner.key, source.key, account);
      if (owner.kind !== "complete" || !owner.value) return owner;
      const retain = index === 0 ? null : chargeResultEntries(account, 1);
      if (retain !== null) return retain;
      const earned = readSuspensionEvidence(account, context, source.key.execution, index === 0 || direct === null ? null
        : { summary: direct, row: directRow, terminal: selected.row });
      if (earned.kind !== "complete") return earned;
      const debit = chargeWork(account, 4);
      if (debit !== null) return debit;
      const handles = earned.value?.handles;
      if (handles === undefined) return { kind: "complete", value: false };
      let end = source.initialization.points.length;
      for (let ordinal = handles.length - 1; ordinal >= 0; ordinal--) {
        const admit = chargeWork(account, 5);
        if (admit !== null) return admit;
        const held = handles[ordinal];
        if (held === undefined || !validIndex(held.deferred.length, end - 1)) return { kind: "complete", value: false };
        const start = end - 2 - held.deferred.length;
        if (row.point >= start) {
          const selected = held.deferred[row.point - start];
          if (row.point >= end - 2 || held.producer !== point.handle.producer || selected?.row !== point.row)
            return { kind: "complete", value: false };
          if (point.kind === "drive-field-need") return { kind: "complete", value: selected.kind === "field" };
          if (selected.kind !== "cell" || selected.cell !== point.cell) return { kind: "complete", value: false };
          if (index !== 0) return { kind: "complete", value: true };
          const at = requirement.at;
          if (mir === null || requirement.kind !== "need" || at.kind !== "body" || at.edge !== null || at.point.statement !== null)
            return { kind: "complete", value: false };
          const term = mir.blocks[at.point.block]?.terminator;
          return term === undefined ? { kind: "complete", value: false } : atFirstDrive(context, account, at, term, mir,
            (_call, drive) => matchesReceivedCell(account, context, summary, at, requirement.cell, source, point, drive, readValues, mir));
        }
        end = start;
      }
      return { kind: "complete", value: false };
    }
    if (row === undefined || point === undefined || point.kind !== kind
      || (point.kind === "need" ? row.cell !== null && !Object.is(row.cell, point.cell)
        || !validIndex(point.cell, source.initialization.cells.length) : row.cell !== null)
      || point.witness.via.length !== witness.via.length - index - 1) return { kind: "complete", value: false };
    const sameRead = sameSource(witness.read, point.witness.read, account);
    if (sameRead.kind !== "complete" || !sameRead.value) return sameRead;
    for (let tail = 0; tail < point.witness.via.length; tail += 1) {
      const work = chargeWork(account, 1);
      if (work !== null) return work;
      const actual = point.witness.via[tail];
      const expected = witness.via[index + tail + 1];
      if (actual === undefined || expected === undefined || !Object.is(actual.row, expected.row)) return { kind: "complete", value: false };
      const sameKey = sameSummary(actual.key, expected.key, account);
      if (sameKey.kind !== "complete" || !sameKey.value) return sameKey;
    }
    if (point.witness.via.length === 0) {
      const work = admitOwnerIdentity({ kind: "summary", key: source.key }, account);
      if (work !== null) return work;
      if (!nodeOwnedBy({ kind: "summary", key: source.key }, point.witness.read, context)) return { kind: "complete", value: false };
    }
  }
  return { kind: "complete", value: true };
}

function fieldNeedExists(point: Extract<InitializationPoint, { readonly kind: "field-need" }>, summary: Summary, mir: MirBody,
  context: FactsVerificationContext, resources: SummaryVerificationResources, readValues: ReadFieldValues): DataflowResult<boolean> {
  const { account } = resources;
  const paid = chargeWork(account, 3);
  if (paid !== null) return paid;
  const field = summary.arena.projections[point.path];
  const { at, place, subject, witness } = point;
  if (field?.id !== point.path || field.projection.kind !== "field" || at.kind !== "body" || at.edge !== null)
    return { kind: "complete", value: false };
  const member = field.projection.member;
  if (place !== null) {
    const actual = mir.places[place];
    const base = actual?.base;
    if (actual?.id !== place || witness.via.length !== 0 || base?.kind !== "place" || base.projection.kind !== "field")
      return { kind: "complete", value: false };
    const held = matchesDirectInput(account, readValues, at, base.place, subject, summary, field.parent);
    if (held.kind !== "complete" || !held.value) return held;
    const occurrence = sameSource(witness.read, { kind: "body", value: base.tir }, account);
    if (occurrence.kind !== "complete" || !occurrence.value) return occurrence;
    const reads = hasMirValueReadAt(mir, at.point.block, at.point.statement, place, () => chargeWork(account, 1));
    if (reads.kind !== "complete" || !reads.value) return reads;
    const same = sameFieldProjection(member, base.projection.member, account);
    return typeof same === "boolean" ? { kind: "complete", value: same } : same;
  }
  const term = at.point.statement === null ? mir.blocks[at.point.block]?.terminator : undefined;
  const via = witness.via[0];
  if (term === undefined || via?.key.kind !== "body")
    return { kind: "complete", value: false };
  const applied = (call: Extract<MirTerminator, { readonly kind: "call" }>, block: BlockId, drive: HandleDriveWitness | null): DataflowResult<boolean> => {
    let original: Summary | null = null;
    const role = mirDispatchRoleOf(call.callee);
    if (role !== null) {
      const selected = context.dispatchAt(account, at.execution, call.tir, role);
      if (selected.kind !== "complete") return selected;
      if (selected.value?.target.kind === "body") {
        const resolved = selectedBodySummary(selected.value.target.execution, context, account);
        if (resolved.kind !== "complete") return resolved;
        if (resolved.value?.signature === selected.value.signature) original = resolved.value;
      }
    } else if (call.callee.kind === "construction") {
      const selected = context.entryPlacementAt(account, at.execution, call.tir, call.callee.execution);
      if (selected.kind !== "complete") return selected;
      const resolved = selectedBodySummary(selected.value ?? call.callee.execution, context, account);
      if (resolved.kind !== "complete") return resolved;
      original = resolved.value;
    } else if (call.callee.kind === "direct" || call.callee.kind === "body") {
      const suspended = call.callee.kind === "direct" && call.callee.resolution.decision.activation !== null;
      const target = suspended ? handleTargetAt(account, context, mir, [mir.body, call.tir.node, block], drive === null ? "eager-call" : "held-value") : null;
      if (target !== null && target.kind !== "complete") return target;
      if (target?.value === null) return { kind: "complete", value: false };
      const selected = target === null ? plainCallSummary(call, context, account, at.execution)
        : boundCallSummary(call, context, account, at.execution, target.value, null);
      if (selected.kind !== "complete") return selected;
      original = selected.value;
    }
    if (original?.key.kind !== "body") return { kind: "complete", value: false };
    const exact = sameSummary(original.key, via.key, account);
    if (exact.kind !== "complete" || !exact.value) return exact;
    const qualified = chargeWork(account, 3);
    if (qualified !== null) return qualified;
    const row = original.initialization.rows[via.row];
    const need = row === undefined ? undefined : original.initialization.points[row.point];
    if (drive !== null && call.callee.kind === "direct" && call.callee.resolution.decision.activation === null) {
      if (row?.cell !== null || row.condition !== 0 || need?.kind !== "drive-field-need") return { kind: "complete", value: false };
      const computation = receivedComputation(account, original, need.handle.producer, "return");
      if (computation.kind !== "complete") return computation;
      if (computation.value === null) return { kind: "complete", value: false };
      return matchesReceivedField(account, context, summary, at, point, original, need, call.callee, computation.value, term.tir.node, drive, readValues, mir);
    }
    const source = need?.kind === "field-need" ? original.arena.projections[need.path] : undefined;
    if (need?.kind !== "field-need" || source?.projection.kind !== "field") return { kind: "complete", value: false };
    const binding = chargeWork(account, 2);
    if (binding !== null) return binding;
    const argument = need.subject.kind === "parameter" ? call.arguments[need.subject.index] : null;
    const operand = need.subject.kind === "receiver" ? call.receiver
      : argument?.kind === "value" && argument.passing === "by-value" ? argument.operand : null;
    const lexical = need.subject.kind === "capture" && call.callee.kind === "body" ? call.callee.captures[need.subject.index] : null;
    if (need.subject.kind === "capture") {
      if (lexical?.capture !== "captured-value" && lexical?.capture !== "captured-location") return { kind: "complete", value: false };
    } else if (operand?.kind !== "place") return { kind: "complete", value: false };
    const mapping = need.subject.kind === "parameter" && call.callee.kind === "direct" ? call.callee.resolution.decision.parameters[need.subject.index] : null;
    return matchesAppliedField(account, context, summary, at, point, original.key.execution, original, need.subject, need.path, null, mapping?.kind === "reference-argument" ? mapping.view : null,
      term.tir.node, drive, readValues, mir, lexical ?? null);
  };
  if (term.kind === "call") return applied(term, at.point.block, null);
  return atFirstDrive(context, account, at, term, mir, (call, drive) => applied(call, drive.block, drive));
}

function atFirstDrive(context: FactsVerificationContext, account: SummaryVerificationResources["account"],
  at: Extract<SummaryPosition, { kind: "body" }>, term: MirTerminator, mir: MirBody,
  visit: (call: Extract<MirTerminator, { kind: "call" }>, drive: HandleDriveWitness) => DataflowResult<boolean>): DataflowResult<boolean> {
  if (term.kind !== "await" && term.kind !== "delegate" || context.nativeFacts.handleActivation !== "when-first-driven") return { kind: "complete", value: false };
  const evidence = readSuspensionEvidence(account, context, at.execution, null);
  if (evidence.kind !== "complete") return evidence;
  const events = evidence.value?.events;
  if (events !== undefined) for (let index = 0; index < events.length; index++) {
    const step = chargeWork(account, 2);
    if (step !== null) return step;
    const event = events[index];
    if (event?.block !== at.point.block || event.node !== term.tir.node) continue;
    const drives = event.drives;
    for (let position = 0; position < drives.length; position++) {
      const read = chargeWork(account, 3);
      if (read !== null) return read;
      const drive = drives[position];
      if (drive === undefined) return { kind: "complete", value: false };
      const call = mir.blocks[drive.block]?.terminator;
      if (call?.kind !== "call" || call.callee.kind !== "direct" || call.tir.node !== drive.node) continue;
      const answer = visit(call, drive);
      if (answer.kind !== "complete" || answer.value) return answer;
    }
  }
  return { kind: "complete", value: false };
}

export function verifyInitialization(summary: Summary, context: FactsVerificationContext,
  resources: SummaryVerificationResources): DataflowStop | (Extract<FactsVerification<SummaryRule>, { readonly kind: "complete" }>
    & { readonly firstHandlePoint: number; readonly completed: number; readonly qualifiedHandle: boolean; readonly hasFieldNeed: boolean }) {
  const { account } = resources;
  const initial = chargeWork(account, 1) ?? chargeResultEntries(account, 8);
  if (initial !== null) return initial;
  const violations: Violation<SummaryRule, FactsSite>[] = [];
  const site: FactsSite = { kind: "summary", summary: summary.key };
  const report = (rule: SummaryRule, text: string): DataflowStop | null => recordFinding(account, violations, "last", rule, site, text);
  const table = summary.initialization;
  let fieldValues: ExecutionValues | null | undefined;
  const readFieldValues: ReadFieldValues = () => {
    const lookup = chargeWork(account, 1);
    if (lookup !== null) return lookup;
    if (fieldValues !== undefined) return { kind: "complete", value: fieldValues };
    if (summary.key.kind !== "body") return { kind: "complete", value: null };
    const read = executionInput(account, context, summary.key.execution);
    if (read.kind === "complete") fieldValues = read.value;
    return read;
  };
  const limits: ConditionLimits = { account, refusal: resources.conditionRefusal, eventCount: table.events.length,
    maximumConditionAlternatives: context.limits.maximumConditionAlternatives };
  const cells = new Set<number>();
  for (const cell of table.cells) {
    const work = chargeWork(account, 1);
    if (work !== null) return work;
    if (!validIndex(cell, summary.arena.cells.length) || !Object.is(summary.arena.cells[cell]?.id, cell) || cells.has(cell)) {
      const stop = report("initialization-cells-resolve", "Initialization formal positions select distinct actual rows of this same source arena.");
      if (stop !== null) return stop;
    }
    const growth = chargeResultEntries(account, 1);
    if (growth !== null) return growth;
    cells.add(cell);
  }
  let previousEvent: readonly [number, string, number, number] | null = null;
  for (const event of table.events) {
    const work = chargeWork(account, 1);
    if (work !== null) return work;
    const selected = subjectProducer(event.subject, summary.key, summary.arena, context, account, null);
    if (selected.kind !== "complete") return selected;
    const producer = selected.value;
    const given = producer !== null && (producer.kind === "receiver" || producer.kind === "parameter"
      || producer.kind === "capture" || producer.kind === "shared" || producer.kind === "cell-content");
    if (producer === null || event.kind === "callback" && !given
      || event.kind === "handle" && !given && (producer.kind !== "handle-formation" || producer.path !== null)) {
      const stop = report("initialization-subjects-exact", "Completion events retain their actual qualified given callback or handle value subject.");
      if (stop !== null) return stop;
    }
    const growth = chargeResultEntries(account, 1);
    if (growth !== null) return growth;
    const next: readonly [number, string, number, number] = [event.kind === "callback" ? 0 : 1,
      ownerKey(event.subject.owner), event.subject.producer, event.exit === "return" ? 0 : 1];
    if (previousEvent !== null && (previousEvent[0] > next[0] || previousEvent[0] === next[0]
      && (previousEvent[1] > next[1] || previousEvent[1] === next[1] && (previousEvent[2] > next[2]
        || previousEvent[2] === next[2] && previousEvent[3] >= next[3])))) {
      const stop = report("initialization-order", "Events are distinct in callback/handle, qualified subject and return/unwind order.");
      if (stop !== null) return stop;
    }
    previousEvent = next;
  }
  const validConditions = new Set<number>();
  let previousCondition: Condition | null = null;
  for (let index = 0; index < table.conditions.length; index += 1) {
    const work = chargeWork(account, 1);
    if (work !== null) return work;
    const condition = table.conditions[index];
    if (condition === undefined) {
      previousCondition = null;
      const stop = report("initialization-conditions-canonical", "Initialization conditions retain their dense canonical antichains.");
      if (stop !== null) return stop;
      continue;
    }
    if (condition.alternatives.length > limits.maximumConditionAlternatives) return refuseAccount(account, resources.conditionRefusal);
    const checked = validateCondition(condition, table.events.length, limits);
    if (checked.kind !== "complete") return checked;
    if (!checked.value) {
      previousCondition = null;
      const stop = report("initialization-conditions-canonical", "Each condition is the actual canonical positive event antichain.");
      if (stop !== null) return stop;
      continue;
    }
    const growth = chargeResultEntries(account, 1);
    if (growth !== null) return growth;
    validConditions.add(index);
    if (index >= 2 && previousCondition !== null) {
      const order = compareConditions(previousCondition, condition, limits);
      if (order.kind !== "complete") return order;
      if (order.value >= 0) {
        const stop = report("initialization-conditions-canonical", "Conditions after false and true are distinct in lexicographic canonical order.");
        if (stop !== null) return stop;
      }
    }
    previousCondition = condition;
  }
  if (table.conditions[0]?.alternatives.length !== 0 || table.conditions[1]?.alternatives.length !== 1
    || table.conditions[1].alternatives[0]?.length !== 0) {
    const stop = report("initialization-conditions-canonical", "Every initialization table retains canonical false at zero and true at one.");
    if (stop !== null) return stop;
  }
  let previousPoint = -1;
  let previousCell = -2;
  const defaults = new Map<number, number>();
  for (const row of table.rows) {
    const work = chargeWork(account, 1);
    if (work !== null) return work;
    const cell = row.cell === null ? -1 : row.cell;
    if (!validIndex(row.point, table.points.length) || table.points[row.point] === undefined
      || !validConditions.has(row.condition) || row.cell !== null && (!validIndex(row.cell, table.cells.length)
        || table.points[row.point]?.kind === "field-need" || table.points[row.point]?.kind === "drive-field-need")
      || row.point < previousPoint || row.point === previousPoint && cell <= previousCell
      || row.point !== previousPoint && row.cell !== null) {
      const stop = report("initialization-rows-exact", "Rows select actual points, formal cell positions and canonical conditions, default first then ascending formal.");
      if (stop !== null) return stop;
    }
    if (row.cell === null) {
      const growth = chargeResultEntries(account, 1);
      if (growth !== null) return growth;
      if (defaults.has(row.point)) {
        const stop = report("initialization-rows-exact", "Every point has exactly one distinguished default row.");
        if (stop !== null) return stop;
      }
      defaults.set(row.point, row.condition);
    } else if (Object.is(defaults.get(row.point), row.condition)) {
      const stop = report("initialization-rows-exact", "Sparse point rows retain only conditions differing from that same point's default.");
      if (stop !== null) return stop;
    }
    previousPoint = row.point;
    previousCell = cell;
  }
  let returns = 0;
  let unwinds = 0;
  let firstHandlePoint = -1;
  let completed = 0;
  let qualifiedHandle = false;
  let hasFieldNeed = false;
  for (let index = 0; index < table.points.length; index += 1) {
    const work = chargeWork(account, 1);
    if (work !== null) return work;
    const point = table.points[index];
    if (point === undefined || !defaults.has(index)) {
      const stop = report("initialization-rows-exact", "Every actual point, including each separate read, retains its own sparse cell state and default.");
      if (stop !== null) return stop;
      if (point === undefined) continue;
    }
    if (point.kind === "return" || point.kind === "unwind") {
      if (point.kind === "return") returns += 1; else unwinds += 1;
      continue;
    }
    if (point.kind === "drive-field-need" || point.kind === "drive-cell-need") {
      if (firstHandlePoint < 0) firstHandlePoint = index;
      const exact = matchesDeferredNeed(account, context, summary, point);
      if (exact.kind !== "complete") return exact;
      if (!exact.value || defaults.get(index) !== 0) {
        const stop = report("initialization-subjects-exact", "A deferred read belongs to the escaping handle's selected computation, saved input and projected field.");
        if (stop !== null) return stop;
      }
      continue;
    }
    if (point.kind === "completed") {
      if (firstHandlePoint < 0) firstHandlePoint = index;
      completed++;
      const handle = subjectProducer(point.handle, summary.key, summary.arena, context, account, point);
      if (handle.kind !== "complete") return handle;
      if (handle.value?.kind !== "handle-formation" && handle.value?.kind !== "returned-handle" || handle.value.path !== null) {
        const stop = report("initialization-subjects-exact", "A completed point retains its actual qualified call-result handle, not an allocation or type-based guess.");
        if (stop !== null) return stop;
      } else qualifiedHandle = true;
      continue;
    }
    if (point.kind === "need" || point.kind === "field-need" || point.kind === "before") {
    const position = resolveSummaryPosition(point.at, summary.key, context, account);
    if (position.kind !== "complete") return position;
    if (!position.value) {
      const stop = report("relational-site-resolves", "A read or before point retains its actual selected execution position or exact selected declared source.");
      if (stop !== null) return stop;
    }
    if (point.kind === "need" || point.kind === "field-need") {
      if (point.kind === "need" && !validIndex(point.cell, table.cells.length)) {
        const stop = report("initialization-cells-resolve", "A read names a formal position selecting its actual required source-arena cell.");
        if (stop !== null) return stop;
      }
      if (point.kind === "field-need") {
        hasFieldNeed = true;
        const selected: DataflowResult<boolean> = typeof position.value === "object"
          ? fieldNeedExists(point, summary, position.value, context, resources, readFieldValues) : { kind: "complete", value: false };
        if (selected.kind !== "complete") return selected;
        if (!selected.value || defaults.get(index) !== 0) {
          const stop = report("initialization-cells-resolve", "A field requirement retains its actual incoming reference, relative field and read point.");
          if (stop !== null) return stop;
        }
      }
      const witness = witnessExists(point, summary, context, resources, typeof position.value === "object" ? position.value : null, readFieldValues);
      if (witness.kind !== "complete") return witness;
      if (!witness.value) {
        const stop = report("initialization-witness", "A requirement retains a finite decreasing chain of actual complete-key need rows ending at its original qualified read.");
        if (stop !== null) return stop;
      }
      continue;
    }
    let found = false;
    for (const exchange of summary.callbacks) {
      const next = chargeWork(account, 1);
      if (next !== null) return next;
      const same = sameSubject(point.subject, exchange.subject, account);
      if (same.kind !== "complete") return same;
      if (!same.value) continue;
      found = true;
      if (exchange.kind === "unknown" && summary.key.kind === "declared"
        && (point.at.kind !== "declared" || !Object.is(defaults.get(index), 0))) {
        const stop = report("initialization-subjects-exact", "A bodyless unknown callback retains the selected declaration occurrence and false before-default, without fabricated invocation credit.");
        if (stop !== null) return stop;
      }
    }
    if (!found) {
      const stop = report("initialization-subjects-exact", "A before point names an actual qualified given callback exchange of this summary.");
      if (stop !== null) return stop;
    }
    }
  }
  if (returns !== (summary.returns ? 1 : 0) || unwinds !== (summary.unwinds ? 1 : 0)) {
    const stop = report("initialization-rows-exact", "Reachable normal and unwinding completion each retain exactly their own point; absent completion grants no exit credit.");
    if (stop !== null) return stop;
  }
  for (const exchange of summary.callbacks) {
    const work = chargeWork(account, 1);
    if (work !== null) return work;
    let before = false;
    for (const point of table.points) {
      const next = chargeWork(account, 1);
      if (next !== null) return next;
      if (point.kind !== "before") continue;
      const same = sameSubject(point.subject, exchange.subject, account);
      if (same.kind !== "complete") return same;
      if (same.value) { before = true; break; }
    }
    if (!before) {
      const stop = report("initialization-subjects-exact", "Every actual given callback exchange retains its before-point cell state, including genuine unknown boundaries.");
      if (stop !== null) return stop;
    }
  }
  return { kind: "complete", violations, firstHandlePoint, completed, qualifiedHandle, hasFieldNeed };
}
