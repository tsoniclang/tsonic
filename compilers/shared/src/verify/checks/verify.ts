import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import type { Fillers } from "../../core/bodies/fillers.js";
import { Place, type Step } from "../../core/storage/place.js";
import { localSlot, Slot } from "../../core/storage/slot.js";
import { rootScope } from "../../core/storage/marks.js";
import { ownedPassing } from "../../types/rows/type-rows.js";
import {
    Facts,
    neverFails,
    type Outcome,
    releaseFailureOnly,
    Verified,
    writtenFailurePossible,
} from "../../core/bodies/verified.js";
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
import { type Journal, Misuse, type NewPlace } from "../places/journal.js";
import { Loans } from "./loans.js";
import { Ownership } from "./ownership.js";
import { solveComparisons } from "../places/overlap.js";
import { checkComparisons, requestComparisons } from "./scan.js";
import { Facts as FlowFacts } from "../../flow/facts.js";
import { planPublication, Publication } from "../releases/publish.js";
import { fillPrefixes } from "../places/prefixes.js";
import { lends } from "../obligations/quiet.js";
import { crossed } from "../releases/retention.js";
import type { State } from "../state/state.js";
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
): boolean {
    if (!lends(course.body, course.evidence)) {
        return true;
    }
    let rule = new Loans(course, owners.records, handover, owners.fallible, suppliers);
    let walk = new Forward<Region, Support>(course.body, owners.conditions, false);
    if (!walk.run(course, rule, reports) || !clean(rule.blame.journal, reports)) {
        return false;
    }
    move(rule).finish();
    return true;
}

// What lives across each suspension. Null if there is a finding or if the work is refused.
function checkSuspensions(
    course: Course,
    owners: Ownership,
    suppliers: Suppliers,
    reports: mut<Reports>,
): Survivors | null {
    if (!waits(course.body)) {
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
    if (facts.fails && !course.effects.contained(bodyOf(handover.owner))) {
        facts.paths = rule.escapes.paths(rule.records.points, rule.fallible.reasons);
    }
    requestComparisons(course, rule.records);
    solveComparisons(course, rule.records);
    checkComparisons(course, rule.records);
    const owned = clean(rule.records.journal, reports);
    if (!checkLoans(course, rule, suppliers, handover, reports) || !owned) {
        return null;
    }
    const survivors = checkSuspensions(course, rule, suppliers, reports);
    if (survivors === null) {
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
