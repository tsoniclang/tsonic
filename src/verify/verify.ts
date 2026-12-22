import { IdList } from "../base/id-list.js";
import type { Body } from "../core/body.js";
import { Place, type Step } from "../core/place.js";
import { Facts, Verified } from "../core/verified.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { type borrow, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { type List, rowAt, rowCount } from "../platform/list.js";
import type { Effects } from "./effects.js";
import type { Evidence } from "./evidence.js";
import { Course, Forward } from "./forward.js";
import { type Journal, Misuse } from "./journal.js";
import { Ownership } from "./ownership.js";
import { type NewPlace, publish } from "./publish.js";
import type { State } from "./state.js";
import type { Subject } from "./subjects.js";

// True if there is nothing to report.
function clean(journal: Journal, reports: mut<Reports>): boolean {
    let result = true;
    for (let position: uint32 = 0; position < journal.count(); position += 1) {
        const entry = journal.at(position);
        if (!is<Misuse>(entry)) continue;
        result = false;
        if (!reports.report(Finding.plain(entry.code, entry.site, entry.related))) return false;
    }
    return result;
}

// The places that the facts name and that the body does not have yet. Null if there are no facts.
function analyse(body: Body, effects: Effects, evidence: Evidence, facts: mut<Facts>, reports: mut<Reports>): List<NewPlace> | null {
    let rule = new Ownership(body, evidence);
    let walk = new Forward<Subject, State>(body);
    rule.begin(walk.facts);
    if (!walk.run(new Course(body, effects, evidence), rule, reports)) return null;
    if (!clean(rule.records.journal, reports)) return null;
    return publish(rule.records, walk.outcomes, facts);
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

// Null after a finding or if the work is refused. `reports` has the reason.
export function verify(body: owned<Body>, effects: Effects, evidence: Evidence, reports: mut<Reports>): Verified | null {
    let facts = new Facts();
    const places = analyse(body, effects, evidence, facts, reports);
    if (places === null) return null;
    addPlaces(body, places);
    return new Verified(move(body), move(facts));
}
