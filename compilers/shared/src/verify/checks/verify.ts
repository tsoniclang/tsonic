import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import type { OperationRow } from "../../core/operations/operation.js";
import { Write } from "../../core/operations/transfer.js";
import type { Parts } from "../../core/operations/parts.js";
import { partSlots } from "../../core/bodies/inputs.js";
import { beforeOperation, enteringBody, type Points } from "../state/recording.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body, BodyRows } from "../../core/bodies/body.js";
import { filled, type Fillers } from "../../core/bodies/fillers.js";
import { Place, type Step } from "../../core/storage/place.js";
import { isTemporary, isResult, localSlot, Slot, type SlotId } from "../../core/storage/slot.js";
import { rootScope } from "../../core/storage/marks.js";
import { ownedPassing } from "../../types/rows/type-rows.js";
import {
    Facts,
    type FieldCut,
    ReachingWrite,
    neverFails,
    type Outcome,
    releaseFailureOnly,
    Verified,
    writtenFailurePossible,
} from "../../core/bodies/verified.js";
import { chargeFlow } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Region } from "../../flow/regions.js";
import { type borrow, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import { conditionsOf } from "../places/conditions.js";
import { askRight, Course } from "../effects/course.js";
import { bodyOf } from "../places/demands.js";
import type { Effects } from "../effects/effects.js";
import type { Evidence } from "../state/evidence.js";
import { Fallible } from "../obligations/fallible.js";
import { Forward } from "./forward.js";
import type { Handover } from "../releases/handover.js";
import { FinalizerEntry, type Journal, Misuse, type NewPlace } from "../places/journal.js";
import { Loans } from "./loans.js";
import { Ownership } from "./ownership.js";
import { solveComparisons } from "../places/overlap.js";
import { checkComparisons, requestComparisons } from "./scan.js";
import { Facts as FlowFacts } from "../../flow/facts.js";
import { planPublication, Publication } from "../releases/publish.js";
import { fillPrefixes } from "../places/prefixes.js";
import { lends } from "../obligations/quiet.js";
import { crossed } from "../releases/retention.js";
import { present, type State, type StateId, unsure } from "../state/state.js";
import type { Subject } from "../state/subjects.js";
import { Suppliers } from "../effects/suppliers.js";
import type { Support } from "../state/supports.js";
import { type Mark, Survivors, Suspension, waits } from "../releases/suspension.js";
import { relate } from "../obligations/threads.js";

function sameSpan(left: Span | null, right: Span | null): boolean {
    if (left === null || right === null) {
        return left === null && right === null;
    }
    return left.start() === right.start() && left.end() === right.end();
}

// Several states of a finalizer can have the same mistake.
class Told {
    private last: PairIndex;
    private entries: List<Misuse>;
    private links: Uint32Vector;

    constructor() {
        this.last = new PairIndex();
        this.entries = createList<Misuse>();
        this.links = new Uint32Vector(0xffff_ffff);
    }

    // Findings keep their first position. A shared finalizer can be
    // entered in a different order from the returns in the source.
    add(this: mut<Told>, entry: Misuse): void {
        const count = rowCount(this.entries);
        const first = this.last.insert(entry.site.start(), entry.site.end(), count);
        let next: uint32 = first === null ? count : first;
        while (next < count) {
            const other: Misuse = rowAt(this.entries, next);
            const exit = entry.displaced;
            if (exit !== null && other.displaced !== null && exit.same(other.displaced)) {
                const before = other.related;
                const at = entry.related;
                if (at !== null && before !== null && at.start() < before.start()) {
                    exchangeRow(this.entries, next, entry);
                }
                return;
            }
            if (
                exit === null &&
                other.displaced === null &&
                other.code.name === entry.code.name &&
                sameSpan(other.related, entry.related)
            ) {
                return;
            }
            const link = this.links.at(next);
            if (link === 0) {
                this.links.replace(next, count + 1);
            }
            next = link === 0 ? count : link - 1;
        }
        appendRow(this.entries, entry);
        this.links.append(0);
    }

    report(reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < rowCount(this.entries); i += 1) {
            const entry: Misuse = rowAt(this.entries, i);
            if (!reports.report(Finding.hinted(entry.code, entry.site, entry.related, entry.advice))) {
                return false;
            }
        }
        return rowCount(this.entries) === 0;
    }
}

// True if there is nothing to report.
function clean(journal: Journal, reports: mut<Reports>): boolean {
    let told = new Told();
    for (let position: uint32 = 0; position < journal.count(); position += 1) {
        const entry = journal.at(position);
        if (is<Misuse>(entry)) {
            told.add(entry);
        }
    }
    return told.report(reports);
}

// All loan requests use the settled comparison answers from the owner walk.
function checkLoans(
    course: Course,
    owners: Ownership,
    suppliers: Suppliers,
    handover: mut<Handover>,
    reports: mut<Reports>,
): Arena<FieldCut> | null {
    if (!lends(course.body, course.evidence)) {
        return new Arena<FieldCut>();
    }
    let rule = new Loans(course, owners.records, handover, owners.fallible, suppliers);
    let walk = new Forward<Region, Support>(course.body, owners.conditions, false);
    if (!walk.run(course, rule, reports) || !clean(rule.blame.journal, reports)) {
        return null;
    }
    const cuts = rule.separations(reports);
    if (cuts === null || !clean(rule.blame.journal, reports)) {
        return null;
    }
    move(rule).finish();
    return move(cuts);
}

// What lives across each suspension. Null if there is a finding or if the work is refused.
function checkSuspensions(
    course: Course,
    owners: Ownership,
    suppliers: Suppliers,
    reports: mut<Reports>,
): Survivors | null {
    if (!owners.records.hasEndWait() && !waits(course.body)) {
        return new Survivors(course.body);
    }
    let rule = new Suspension(course, owners.records, owners.fallible, suppliers);
    let walk = new Forward<Slot, Mark>(course.body, owners.conditions, false);
    rule.begin(walk.facts);
    if (!walk.run(course, rule, reports)) {
        return null;
    }
    if (!clean(rule.journal, reports)) {
        return null;
    }
    const none = new Survivors(course.body);
    const survivors = move(rule.survivors);
    rule.survivors = move(none);
    return move(survivors);
}

// The places that the facts name and that the body does not have yet. Null if there are no facts.
class Published {
    readonly error: boolean;
    readonly places: List<NewPlace>;
    readonly homes: List<Slot>;

    constructor(error: boolean, places: owned<List<NewPlace>>, homes: owned<List<Slot>>) {
        this.homes = move(homes);
        this.error = error;
        this.places = move(places);
    }
}

function part(course: Course, operation: Parts, slot: SlotId): boolean {
    const parts = partSlots(course.body.rows, operation);
    for (let i: uint32 = 0; i < parts.count(); i += 1) {
        if (parts.at(i).same(slot)) {
            return true;
        }
    }
    return false;
}

// Search the established predecessor relation. Reverse a matching return
// through its own finalizer entry, preserving any outer waiting callers.
function reaching(points: Points, course: Course, point: uint32, slot: SlotId, sources: mut<PairIndex>): void {
    let pending = new PairIndex();
    let waiting = new PairIndex();
    pending.insert(point, 0, 0);
    for (let i: uint32 = 0; i < pending.count(); i += 1) {
        const at = pending.leftAt(i);
        const stack = pending.rightAt(i);
        if (points.phase(at) === enteringBody) {
            sources.insert(0, 0, 0);
            continue;
        }
        for (let j: uint32 = 0; j < points.incoming(at); j += 1) {
            const edge = points.predecessor(at, j);
            const from = points.from(edge);
            const mate = points.mate(edge);
            let next = stack;
            if (mate !== null) {
                if (mate !== from) {
                    const key = waiting.count() + 1;
                    next = waiting.insert(mate, stack, key) ?? key;
                } else if (stack !== 0) {
                    if (waiting.leftAt(stack - 1) !== mate) {
                        continue;
                    }
                    next = waiting.rightAt(stack - 1);
                }
            }
            const by = points.definition(edge);
            if (by !== null) {
                const instruction = course.body.row(by);
                const operation = instruction.operation;
                if (is<Write>(operation)) {
                    const root = course.body.rows.places.at(operation.place).root;
                    if (is<Id<Slot>>(root) && root.same(slot)) {
                        sources.insert(by.position + 1, 0, 0);
                        continue;
                    }
                } else if (is<Parts>(operation)) {
                    if (part(course, operation, slot)) {
                        sources.insert(0, 0, 0);
                        continue;
                    }
                } else {
                    const result = filled(course.body, instruction.operation);
                    if (result !== null && result.same(slot)) {
                        sources.insert(0, 0, 0);
                        continue;
                    }
                }
            }
            pending.insert(from, next, 0);
        }
    }
}

// A temporary has a single lifetime. Construction and mutually exclusive
// initializers need no versions. Only mutable storage can lose a supplier.
function publishWrites(points: Points, course: Course, facts: mut<Facts>): void {
    let changes = new PairIndex();
    const rows: borrow<BodyRows> = course.body.rows;
    for (let i: uint32 = 0; i < rows.operations.count(); i += 1) {
        const operation = rows.operations.at(new Id<OperationRow>(i)).operation;
        if (!is<Write>(operation)) {
            continue;
        }
        const place = rows.places.at(operation.place);
        const root = place.root;
        if (!is<Id<Slot>>(root)) {
            continue;
        }
        const slot = rows.slots.at(root);
        if (isTemporary(slot) || isResult(slot)) {
            continue;
        }
        if (place.steps.count !== 0 || course.fillers.source(root) === null) {
            changes.insert(root.position, 0, 0);
        }
    }
    if (changes.count() === 0) {
        return;
    }
    for (let point: uint32 = 0; point < points.count(); point += 1) {
        if (points.phase(point) !== beforeOperation || points.incoming(point) === 0) {
            continue;
        }
        const read = new Id<OperationRow>(points.site(point));
        const inputs = course.inputs.of(read);
        for (let i: uint32 = 0; i < inputs.count(); i += 1) {
            const slot = inputs.at(i).slot;
            if (changes.lookup(slot.position, 0) === null) {
                continue;
            }
            let sources = new PairIndex();
            reaching(points, course, point, slot, sources);
            for (let j: uint32 = 0; j < sources.count(); j += 1) {
                const key = sources.leftAt(j);
                const write = key === 0 ? null : new Id<OperationRow>(key - 1);
                facts.writes.add(new ReachingWrite(read, slot, write));
            }
        }
    }
}

// Zero means that the backwards scan has not encountered this slot yet.
// A missing whole-slot row is empty. A partial move inside it is a separate fact.
function presence(state: StateId | null): uint32 {
    if (state === null || !present(state)) {
        return 1;
    }
    return unsure(state) ? 3 : 2;
}

// Pair consecutive settled visits of each Protect, even when visits to
// nested finalizers intervene. The log includes changes made by undo.
function publishFinalizers(
    journal: Journal,
    held: FlowFacts<Subject, State>,
    course: Course,
    facts: mut<Facts>,
    reports: mut<Reports>,
): boolean {
    const rows: borrow<BodyRows> = course.body.rows;
    let last = zeros(rows.operations.count());
    let previous = new Uint32Vector(0xffff_ffff);
    let repeated = false;
    for (let i: uint32 = 0; i < journal.count(); i += 1) {
        const entry = journal.at(i);
        if (is<FinalizerEntry>(entry)) {
            const before = last.at(entry.protect.position);
            previous.append(before);
            last.replace(entry.protect.position, entry.log + 1);
            if (before !== 0) {
                repeated = true;
            }
        }
    }
    if (!repeated) {
        return true;
    }
    const slots = rows.slots.count();
    let seen = zeros(slots);
    let later = zeros(slots);
    let end = held.logged();
    for (let i = journal.count(); i > 0; i -= 1) {
        const entry = journal.at(i - 1);
        if (!is<FinalizerEntry>(entry)) {
            continue;
        }
        const before = previous.pop();
        if (before === 0) {
            continue;
        }
        const start = before - 1;
        const cost = entry.log - start;
        if (cost !== 0 && !reports.spend(cost)) {
            const site = course.evidence.span(rows.operations.at(entry.protect).origin);
            if (!reports.admitWork(chargeFlow, cost, site)) {
                return false;
            }
        }
        // Restore the later entry once, without disturbing holdings needed by releases.
        while (end > entry.log) {
            end -= 1;
            const change = held.loggedAt(end);
            const slot = change.key.position;
            if (slot < slots) {
                later.replace(slot, presence(change.before));
            }
        }
        // Only the first change of a whole slot in this interval gives its
        // state at the earlier entry. Other subjects start beyond the slots.
        for (let j = start; j < entry.log; j += 1) {
            const change = held.loggedAt(j);
            const slot = change.key.position;
            if (slot >= slots || seen.at(slot) === i) {
                continue;
            }
            seen.replace(slot, i);
            const known = later.at(slot);
            const after = known === 0 ? presence(held.get(change.key)) : known;
            if (presence(change.before) !== after) {
                facts.finalizerDifferences.insert(slot, 0, 1);
            }
        }
    }
    return true;
}

function analyse(course: Course, handover: mut<Handover>, facts: mut<Facts>, reports: mut<Reports>): Published | null {
    const fillers: borrow<Fillers> = course.fillers;
    const conditions = conditionsOf(course, fillers, reports);
    if (conditions === null) {
        return null;
    }
    const suppliers = new Suppliers(course.body.rows, fillers);
    let fallible = new Fallible(course, suppliers);
    let rule = new Ownership(course, fallible, conditions, fillers, handover.request);
    let walk = new Forward<Subject, State>(course.body, conditions, true);
    rule.begin(walk.facts);
    if (!walk.run(course, rule, reports)) {
        return null;
    }
    const empty = createList<Outcome>();
    const outcomes = move(walk.outcomes);
    walk.outcomes = move(empty);
    const spent = new FlowFacts<Subject, State>();
    let held = move(walk.facts);
    walk.facts = move(spent);
    rule.records.points = move(walk).takePoints();
    if (!facts.effect.same(neverFails) && !course.effects.contained(bodyOf(handover.owner))) {
        facts.paths = rule.escapes.paths(rule.records.points, rule.fallible.reasons);
    }
    requestComparisons(course, rule.records);
    solveComparisons(course, rule.records);
    checkComparisons(course, rule.records);
    rule.records.indexWaits();
    const owned = clean(rule.records.journal, reports);
    const cuts = checkLoans(course, rule, suppliers, handover, reports);
    if (cuts === null || !owned) {
        return null;
    }
    facts.cuts = move(cuts);
    const survivors = checkSuspensions(course, rule, suppliers, reports);
    if (survivors === null) {
        return null;
    }
    publishWrites(rule.records.points, course, facts);
    if (rule.records.points.hasFrames() && !publishFinalizers(rule.records.journal, held, course, facts, reports)) {
        return null;
    }
    crossed(handover, rule.records);
    relate(handover.threads, handover.owner, rule.records, outcomes, course);
    const work = planPublication(rule.records, held, reports);
    if (work === null) {
        return null;
    }
    let publisher = new Publication(rule.records, move(work), facts, rule.fallible, handover.uses);
    const needsError = publisher.run(survivors, outcomes);
    const none = createList<Slot>();
    const homes = move(publisher.homes);
    publisher.homes = move(none);
    const places = move(publisher).finish();
    facts.ends = move(fallible).takeEnds();
    return new Published(needsError, move(places), move(homes));
}

function addPlaces(body: mut<Body>, places: List<NewPlace>): void {
    for (let position: uint32 = 0; position < rowCount(places); position += 1) {
        const place: borrow<NewPlace> = rowAt(places, position);
        let steps = new IdList<Step>();
        for (let step: uint32 = 0; step < rowCount(place.steps); step += 1) {
            steps.append(body.rows.steps.add(rowAt(place.steps, step)));
        }
        const run = body.rows.pool.run(steps);
        body.rows.places.add(new Place(place.slot, run, place.type));
    }
}

// Null after a finding or if the work is refused. `reports` has the reason. After the last body the caller has to solve
// the demands that the handovers have recorded.
export function verify(
    body: owned<Body>,
    effects: Effects,
    evidence: Evidence,
    handover: mut<Handover>,
    reports: mut<Reports>,
): Verified | null {
    const owner = bodyOf(handover.owner);
    const status = effects.of(effects.row(owner));
    let facts = new Facts(status.written ? writtenFailurePossible : status.fails ? releaseFailureOnly : neverFails);
    const places = analyse(new Course(body, effects, evidence, askRight), handover, facts, reports);
    if (places === null) {
        return null;
    }
    addPlaces(body, places.places);
    if (places.error) {
        body.error = body.rows.slots.add(new Slot(localSlot, evidence.errorType(), ownedPassing, null, rootScope()));
    }
    for (let i: uint32 = 0; i < rowCount(places.homes); i += 1) {
        body.rows.slots.add(rowAt(places.homes, i));
    }
    fillPrefixes(body, facts);
    return new Verified(move(body), move(facts));
}
