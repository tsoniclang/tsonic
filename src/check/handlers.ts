import { legacyCatchBody, legacyCatchClause, legacyCatchParameter, legacyFinallyBody, legacyTryBody } from "../syntax/legacy.js";
import { chargeFlow } from "../diagnostics/dimensions.js";
import { kindVoid } from "../model/type-kinds.js";
import { actCatch, actCatchParameter, actFinally, actLocalName } from "./action-kinds.js";
import { valueMode } from "../types/origins.js";
import { type NodeId } from "../syntax/node.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, swapRows, type List } from "../platform/list.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import type { Completion, ExitStreamId } from "./scope-exits.js";
import { type Control, exitThrow, exitClose, exitReturn } from "./control.js";
import { Incoming, type Split } from "./flow-facts.js";
import type { Initialization } from "./initialization.js";
import type { OperandExits } from "./operand-exits.js";
import { evaluation } from "./call-actions.js";

class Transfer {
    readonly exit: Completion;
    state: Incoming;

    constructor(exit: Completion) {
        this.state = new Incoming();
        this.exit = exit;
    }
}

class Handler {
    private readonly position: uint32;
    readonly recipient: uint32 | null;
    readonly pending: uint32 | null;
    readonly site: NodeId;
    readonly outer: ExitStreamId;
    readonly split: Split;
    transfers: List<Transfer>;
    private normal: Incoming;
    private combined: Incoming;
    private changed: Incoming;
    private finalMark: uint32;
    private catches: boolean;
    private finalizes: boolean;
    private section: NodeId;
    private readonly finalizer: NodeId | null;
    private closing: boolean;
    private pendingOwner: NodeId | null;

    constructor(syntax: Syntax, site: NodeId, writes: mut<Initialization>, outer: ExitStreamId,
        position: uint32, recipient: uint32 | null, pending: uint32 | null) {
        this.transfers = createList<Transfer>();
        this.normal = new Incoming();
        this.combined = new Incoming();
        this.changed = new Incoming();
        this.finalMark = 0;
        this.catches = false;
        this.finalizes = false;
        this.section = legacyTryBody(syntax, site);
        this.closing = false;
        this.pendingOwner = null;
        this.site = site;
        this.position = position;
        this.recipient = recipient;
        this.pending = pending;
        this.outer = outer;
        this.split = writes.journal.split(site);
        this.finalizer = legacyFinallyBody(syntax, site);
    }

    route(this: mut<Handler>, syntax: Syntax, headers: mut<Headers>, writes: mut<Initialization>, exit: Completion,
        reports: mut<Reports>, exits: mut<OperandExits | null>, operand: uint32 | null): boolean {
        if (this.finalizing()) throw new Error("Superseded handler");
        if (!reports.admitWork(chargeFlow, 1, syntax.span(exit.source))) return false;
        const slot = rowCount(this.transfers);
        appendRow(this.transfers, new Transfer(exit));
        if (operand !== null) {
            if (exits === null || (!exit.kind.same(exitThrow) && !exit.kind.same(exitClose))) throw new Error("Missing operand route");
            exits.edit(operand, exit.source, exit.kind.same(exitClose)).route(this.position, slot);
        }
        return writes.journal.collect(this.split.mark, this.site.position, editRow(this.transfers, slot).state,
            headers.editTypes(), syntax.span(exit.source), reports);
    }

    rewind(this: mut<Handler>, mark: uint32): void {
        while (rowCount(this.transfers) > mark) popRow(this.transfers);
    }

    boundary(syntax: Syntax, block: NodeId): NodeId {
        const body = legacyCatchBody(syntax, this.site);
        if (body !== null && body.position === this.section.position && body.position === block.position) {
            return legacyCatchParameter(syntax, this.site) ?? block;
        }
        return block;
    }

    protectedOwner(): NodeId | null { return this.finalizing() ? this.pendingOwner : null; }

    finalizing(): boolean {
        return this.finalizer !== null && this.section.position === this.finalizer.position;
    }

    onClose(): boolean { return this.closing && this.finalizing(); }

    beginSection(this: mut<Handler>, syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, writes: mut<Initialization>,
        control: mut<Control>, reports: mut<Reports>): boolean | null {
        const span = syntax.span(this.site);
        if (this.finalizing()) {
            if (control.live() && !writes.journal.collect(this.finalMark, this.site.position, this.changed, headers.editTypes(), span, reports)) return null;
            if (writes.loans !== null) {
                if (!reports.admitWork(chargeFlow, rowCount(this.transfers), span)) return null;
                for (let index: uint32 = 0; index < rowCount(this.transfers); index += 1) {
                    const exit = rowAt(this.transfers, index).exit;
                    if (exit.kind.same(exitReturn)) writes.loans.pendingReturn(exit.source, false);
                }
            }
            return false;
        }
        if (control.live()) {
            if (!writes.journal.collect(this.split.mark, this.site.position, this.normal, headers.editTypes(), span, reports)) return null;
            if (this.finalizer !== null && !writes.journal.collect(this.split.mark, this.site.position, this.combined, headers.editTypes(), span, reports)) return null;
        }
        if (!writes.journal.rewind(this.split.mark, span, reports)) return null;
        const clause = legacyCatchClause(syntax, this.site);
        const body = legacyCatchBody(syntax, this.site);
        if (clause !== null && body !== null && this.section.position !== body.position) {
            this.section = body;
            let failures = new Incoming();
            const count = rowCount(this.transfers);
            if (!reports.admitWork(chargeFlow, count, span)) return null;
            let kept: uint32 = 0;
            for (let index: uint32 = 0; index < count; index += 1) {
                const transfer = rowAt(this.transfers, index);
                if (transfer.exit.kind.same(exitThrow)) {
                    if (!writes.journal.include(failures, transfer.state, headers.editTypes(), span, reports)) return null;
                } else {
                    if (kept !== index) swapRows(this.transfers, kept, index);
                    kept += 1;
                }
            }
            this.rewind(kept);
            this.catches = failures.paths !== 0;
            if (!writes.journal.resume(failures, headers.editTypes(), span, reports)) return null;
            builder.decide(clause, evaluation(actCatch, headers.editTypes().primitive(kindVoid)));
            const parameter = legacyCatchParameter(syntax, this.site);
            if (parameter !== null) {
                const error = headers.editTypes().errorType();
                const catchParameter = builder.output.ops.addLocalAction(actCatchParameter, error, parameter, error, valueMode);
                builder.decide(parameter, catchParameter);
                const localName = builder.output.ops.addLocalAction(actLocalName, error, parameter, error, valueMode);
                builder.decide(syntax.child(parameter, 0), localName);
            }
            control.section(syntax, body, this.catches);
            return true;
        }
        const finalizer = this.finalizer;
        if (finalizer === null) return false;
        this.section = finalizer;
        if (!reports.admitWork(chargeFlow, rowCount(this.transfers), span)) return null;
        for (let index: uint32 = 0; index < rowCount(this.transfers); index += 1) {
            const transfer = rowAt(this.transfers, index);
            if (transfer.exit.kind.same(exitClose)) this.closing = true;
            if (transfer.exit.kind.same(exitReturn)) if (writes.loans !== null) writes.loans.pendingReturn(transfer.exit.source, true);
            if (transfer.exit.obligation !== null) this.pendingOwner = transfer.exit.obligation;
            if (!writes.journal.include(this.combined, transfer.state, headers.editTypes(), span, reports)) return null;
        }
        this.finalizes = this.combined.paths !== 0;
        if (!writes.journal.resume(this.combined, headers.editTypes(), span, reports)) return null;
        this.finalMark = writes.journal.mark();
        builder.decide(syntax.child(this.site, syntax.childCount(this.site) - 1), evaluation(actFinally, headers.editTypes().primitive(kindVoid)));
        control.section(syntax, finalizer, this.finalizes);
        return true;
    }

    resumes(): boolean { return this.finalizer === null || this.changed.paths !== 0; }

    resume(syntax: Syntax, headers: mut<Headers>, writes: mut<Initialization>, state: Incoming, reports: mut<Reports>): boolean {
        const span = syntax.span(this.site);
        return writes.journal.rewind(this.split.mark, span, reports) && writes.journal.resume(state, headers.editTypes(), span, reports)
            && (this.finalizer === null || writes.journal.resume(this.changed, headers.editTypes(), span, reports));
    }

    finish(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, writes: mut<Initialization>, control: mut<Control>,
        reports: mut<Reports>): boolean {
        const live = this.resumes() && this.normal.paths !== 0;
        if (!writes.journal.rewind(this.split.mark, syntax.span(this.site), reports)) return false;
        writes.journal.restoreBoundary(this.split);
        if (live && !this.resume(syntax, headers, writes, this.normal, reports)) return false;
        const protection = builder.output.ops.addProtection(headers.editTypes().primitive(kindVoid), this.catches, this.finalizes, this.resumes(), live);
        builder.decide(this.site, protection);
        control.section(syntax, null, live);
        return true;
    }
}

export class Handlers {
    private frames: List<Handler> | null;

    constructor() { this.frames = null; }

    count(): uint32 { return this.frames === null ? 0 : rowCount(this.frames); }

    at(position: owned<uint32>): borrow<Handler> {
        if (this.frames === null) throw new Error("Missing handler");
        return rowAt(this.frames, position);
    }

    edit(this: mut<Handlers>, position: uint32): mut<Handler> {
        if (this.frames === null) throw new Error("Missing handler");
        return editRow(this.frames, position);
    }

    open(this: mut<Handlers>, syntax: Syntax, site: NodeId, writes: mut<Initialization>, outer: ExitStreamId): void {
        if (this.frames === null) this.frames = createList<Handler>();
        const position = rowCount(this.frames);
        const recipient = this.intercept(null);
        const pending = this.pending();
        appendRow(this.frames, new Handler(syntax, site, writes, outer, position, recipient, pending));
    }

    close(this: mut<Handlers>): Handler {
        if (this.frames === null) throw new Error("Missing handler");
        return popRow(this.frames);
    }

    private pending(): uint32 | null {
        const depth = this.count();
        if (depth === 0) return null;
        const top = this.at(depth - 1);
        if (!top.finalizing()) return null;
        return top.protectedOwner() === null ? top.pending : depth - 1;
    }

    abandoned(loop: NodeId | null): NodeId | null {
        const position = this.pending();
        if (position === null) return null;
        const frame = this.at(position);
        return loop !== null && loop.position > frame.site.position ? null : frame.protectedOwner();
    }

    intercept(target: NodeId | null): uint32 | null {
        const depth = this.count();
        if (depth === 0) return null;
        const top = this.at(depth - 1);
        const position = top.finalizing() ? top.recipient : depth - 1;
        if (position === null || (target !== null && target.position >= this.at(position).site.position)) return null;
        return position;
    }
}
