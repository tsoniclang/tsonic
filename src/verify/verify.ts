import { Id } from "../base/id.js";
import type { Body } from "../core/body.js";
import type { OperationRow } from "../core/operation.js";
import type { Continuation, LivePlace, ReleaseStep } from "../core/release.js";
import { Run } from "../core/run.js";
import type { Slot } from "../core/slot.js";
import { Facts, OperationFacts, Verified } from "../core/verified.js";
import { issueLOCAL01 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, move, type mut, type owned, type uint32 } from "../platform/core.js";
import type { Effects } from "./effects.js";
import type { Evidence } from "./evidence.js";
import { Course, Forward } from "./forward.js";
import { Initialization, type Ready } from "./initialization.js";

function report(body: Body, rule: Initialization, evidence: Evidence, reports: mut<Reports>): boolean {
    for (let position: uint32 = 0; position < rule.misread.count(); position += 1) {
        const operation = rule.misread.at(position);
        const slot = rule.culprit(operation);
        const name = slot === null ? null : body.rows.slots.at(slot).name;
        if (name === null) throw new Error("Missing name of a slot that was read");
        const site = evidence.span(body.rows.operations.at(operation).origin);
        if (!reports.report(Finding.plain(issueLOCAL01, site, evidence.span(name.origin)))) return false;
    }
    return rule.misread.count() === 0;
}

function analyse(body: Body, effects: Effects, evidence: Evidence, reports: mut<Reports>): Facts | null {
    let rule = new Initialization(body);
    let walk = new Forward<Slot, Ready>(body);
    rule.begin(walk.facts);
    if (!walk.run(new Course(body, effects, evidence), rule, reports)) return null;
    if (!report(body, rule, evidence, reports)) return null;
    if (body.result !== null && walk.ends()) throw new Error("Body ends without its result");
    let facts = new Facts();
    for (let row: uint32 = 0; row < body.rows.operations.count(); row += 1) {
        const outcome = walk.outcome(new Id<OperationRow>(row));
        facts.operations.append(new OperationFacts(outcome.fails, outcome.completes, new Run<ReleaseStep>(0, 0),
            new Run<LivePlace>(0, 0), new Run<Continuation>(0, 0)));
    }
    rule.exits.publish(facts, body.rows.scopes.count());
    return move(facts);
}

// Null after a finding or if the work is refused. `reports` has the reason.
export function verify(body: owned<Body>, effects: Effects, evidence: Evidence, reports: mut<Reports>): Verified | null {
    const facts = analyse(body, effects, evidence, reports);
    if (facts === null) return null;
    return new Verified(move(body), move(facts));
}
