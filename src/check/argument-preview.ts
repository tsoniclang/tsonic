import { chargeCandidate } from "../diagnostics/dimensions.js";
import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId } from "../names/declaration.js";
import type { Reports } from "../diagnostics/reports.js";
import { move, Error, type mut, type owned } from "../platform/core.js";
import { appendRow, popRow, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import type { ExitReason } from "./control.js";
import { Initialization } from "./initialization.js";
import type { Invocation } from "./invocation.js";
import { LocalFlow } from "./locals.js";
import { Alternatives } from "./selection.js";
import { Statement, walk } from "./statements.js";

export function inspectArguments(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, owner: DeclarationId,
    builder: mut<BodyBuilder>, frame: owned<Invocation>, reports: mut<Reports>): Invocation {
    frame.cursor.failed = true;
    const call = popRow(frame.cursor.pending);
    const root = call.node;
    const site = syntax.span(root);
    // A deferred range can span gaps in the saved operand prefix.
    if (!reports.admitWork(chargeCandidate, call.next, site)) return move(frame);
    const next = call.next;
    const blocked = call.blocked;
    const protectedOperation = call.protectedOperation;
    const prefix = call.literals === null ? null : call.literals.mark();
    const established = frame.locals.writes.hasPlaces();
    let trial = new LocalFlow(syntax, null, frame.locals.arrow);
    frame = Initialization.preview(move(frame), trial.writes, site, reports);
    if (reports.stopped()) return move(frame);
    const mark = builder.mark();
    const obligations = headers.mark();
    const findings = reports.beginFlow();
    let inquiry = new Statement(false);
    inquiry.preview = new Alternatives();
    appendRow(inquiry.pending, move(call));
    let result: ExitReason | null;
    builder.preparation.beginArguments();
    try {
        result = walk(syntax, bindings, headers, owner, builder, root, trial, inquiry, reports);
        if (established) frame.locals.writes.restorePlaces(move(trial));
    } finally {
        builder.preparation.endArguments();
    }
    if (reports.stopped() || builder.preparation.pending()) return move(frame);
    if (!reports.admitWork(chargeCandidate, builder.since(mark), site)) return move(frame);
    builder.rewind(mark);
    headers.rewind(obligations);
    if (result === null) {
        reports.commitFlow(findings);
        return move(frame);
    }
    reports.discardFlow(findings);
    if (inquiry.preview === null || inquiry.preview.selected === null) throw new Error("Missing contextual signature");
    if (!frame.locals.writes.live() || !frame.locals.writes.journal.openChoice(root)) inquiry.preview.viable = null;
    let completed = popRow(inquiry.pending);
    if (completed.node.position !== root.position || rowCount(inquiry.pending) !== 0) throw new Error("Wrong preview root");
    completed.next = next;
    completed.blocked = blocked;
    completed.protectedOperation = protectedOperation;
    if (prefix === null) completed.literals = null;
    else {
        if (completed.literals === null) throw new Error("Missing operand prefix");
        completed.literals.rewind(prefix);
    }
    completed.alternatives = move(inquiry.preview);
    inquiry.preview = null;
    appendRow(frame.cursor.pending, move(completed));
    frame.cursor.failed = false;
    return move(frame);
}
