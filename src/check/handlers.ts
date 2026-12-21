import type { NodeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder, Completion } from "./contexts.js";
import type { Control } from "./control.js";
import { Incoming, type Initialization, type Split } from "./initialization.js";
import type { OperandExit } from "./operand-exits.js";
import type { LocalFlow } from "./locals.js";
import { EvaluationAction, LocalAction, Protection } from "./operations.js";

type Phase = "Body" | "Catch" | "Finally";

export class Transfer {
    readonly exit: Completion;
    readonly state: Incoming;

    constructor(exit: Completion) {
        this.state = new Incoming();
        this.exit = exit;
    }
}

export class Handler {
    readonly parent: Handler | null;
    readonly site: NodeId;
    readonly outer: List<Completion>;
    readonly split: Split;
    exits: List<Completion>;
    transfers: List<Transfer>;
    readonly normal: Incoming;
    private readonly combined: Incoming;
    private readonly changed: Incoming;
    private finalMark: uint32;
    private catches: boolean;
    private finalizes: boolean;
    private phase: Phase;
    private readonly hasFinally: boolean;
    private closing: boolean;
    private pendingOwner: NodeId | null;

    constructor(syntax: Syntax, site: NodeId, locals: mut<LocalFlow>, outer: List<Completion>) {
        this.exits = createList<Completion>();
        this.transfers = createList<Transfer>();
        this.normal = new Incoming();
        this.combined = new Incoming();
        this.changed = new Incoming();
        this.finalMark = 0;
        this.catches = false;
        this.finalizes = false;
        this.phase = "Body";
        this.closing = false;
        this.pendingOwner = null;
        this.site = site;
        this.parent = locals.handler;
        this.outer = outer;
        this.split = locals.writes.split(site);
        this.hasFinally = syntax.finallyBody(site) !== null;
    }

    private save(this: mut<Handler>, syntax: Syntax, headers: Headers, writes: mut<Initialization>, state: mut<Incoming>,
        source: NodeId, reports: mut<Reports>): boolean {
        return writes.collect(this.split.mark, this.site.index(), state, headers.types(), syntax.span(source), reports)
            && (!this.hasFinally || writes.collect(this.split.mark, this.site.index(), this.combined,
                headers.types(), syntax.span(source), reports));
    }

    route(this: mut<Handler>, syntax: Syntax, headers: Headers, writes: mut<Initialization>, exit: Completion,
        reports: mut<Reports>, operand: mut<OperandExit> | null): boolean {
        if (this.phase === "Finally") throw new Error("Superseded handler");
        if (!reports.admitWork("flow", 1, syntax.span(exit.source))) return false;
        const transfer = new Transfer(exit);
        appendRow(this.transfers, transfer);
        if (operand !== null) operand.state = transfer.state;
        return writes.collect(this.split.mark, this.site.index(), transfer.state, headers.types(), syntax.span(exit.source), reports);
    }

    rewind(this: mut<Handler>, mark: uint32): void {
        while (rowCount(this.transfers) > mark) popRow(this.transfers);
    }

    intercepts(loop: NodeId | null): boolean {
        return this.phase !== "Finally" && (loop === null || loop.index() < this.site.index());
    }

    boundary(syntax: Syntax, block: NodeId): NodeId {
        const body = this.phase === "Catch" ? syntax.catchBody(this.site) : null;
        if (body !== null && body.index() === block.index()) {
            return syntax.catchParameter(this.site) ?? block;
        }
        return block;
    }

    protectedOwner(): NodeId | null { return this.phase === "Finally" ? this.pendingOwner : null; }

    finalizing(): boolean { return this.phase === "Finally"; }

    onClose(): boolean { return this.closing && this.phase === "Finally"; }

    beginSection(this: mut<Handler>, syntax: Syntax, headers: Headers, builder: mut<BodyBuilder>, writes: mut<Initialization>,
        control: mut<Control>, reports: mut<Reports>): "Continue" | "Exit" | null {
        const types = headers.types();
        const span = syntax.span(this.site);
        if (this.phase === "Finally") {
            if (control.live() && !writes.collect(this.finalMark, this.site.index(), this.changed, types, span, reports)) return null;
            if (writes.loans !== null) {
                if (!reports.admitWork("flow", rowCount(this.transfers), span)) return null;
                for (let index: uint32 = 0; index < rowCount(this.transfers); index += 1) {
                    const exit = rowAt(this.transfers, index).exit;
                    if (exit.kind === "Return") writes.loans.pendingReturn(exit.source, false);
                }
            }
            return "Exit";
        }
        if (control.live() && !this.save(syntax, headers, writes, this.normal, this.site, reports)) return null;
        if (!writes.rewind(this.split.mark, span, reports)) return null;
        const clause = syntax.catchClause(this.site);
        const body = syntax.catchBody(this.site);
        if (this.phase === "Body" && clause !== null && body !== null) {
            this.phase = "Catch";
            const failures = new Incoming();
            const count = rowCount(this.transfers);
            if (!reports.admitWork("flow", count, span)) return null;
            let kept: uint32 = 0;
            for (let index: uint32 = 0; index < count; index += 1) {
                const transfer = rowAt(this.transfers, index);
                if (transfer.exit.kind === "Throw") {
                    if (!writes.include(failures, transfer.state, types, span, reports)) return null;
                } else {
                    if (kept !== index) replaceRow(this.transfers, kept, transfer);
                    kept += 1;
                }
            }
            this.rewind(kept);
            this.catches = failures.paths !== 0;
            if (!writes.resume(failures, types, span, reports)) return null;
            builder.decide(clause, new EvaluationAction("Catch", types.primitive("Void")));
            const parameter = syntax.catchParameter(this.site);
            if (parameter !== null) {
                const error = types.errorType();
                builder.decide(parameter, new LocalAction("CatchParameter", error, parameter, error, "Value"));
                builder.decide(syntax.child(parameter, 0), new LocalAction("LocalName", error, parameter, error, "Value"));
            }
            control.section(body, this.catches);
            return "Continue";
        }
        const finalizer = syntax.finallyBody(this.site);
        if (finalizer === null) return "Exit";
        this.phase = "Finally";
        if (!reports.admitWork("flow", rowCount(this.transfers), span)) return null;
        for (let index: uint32 = 0; index < rowCount(this.transfers); index += 1) {
            const transfer = rowAt(this.transfers, index);
            if (transfer.exit.kind === "Close") this.closing = true;
            if (transfer.exit.kind === "Return") if (writes.loans !== null) writes.loans.pendingReturn(transfer.exit.source, true);
            if (transfer.exit.obligation !== null) this.pendingOwner = transfer.exit.obligation;
            if (!writes.include(this.combined, transfer.state, types, span, reports)) return null;
        }
        this.finalizes = this.combined.paths !== 0;
        if (!writes.resume(this.combined, types, span, reports)) return null;
        this.finalMark = writes.mark();
        builder.decide(syntax.child(this.site, syntax.childCount(this.site) - 1), new EvaluationAction("Finally", types.primitive("Void")));
        control.section(finalizer, this.finalizes);
        return "Continue";
    }

    resumes(): boolean { return !this.hasFinally || this.changed.paths !== 0; }

    resume(syntax: Syntax, headers: Headers, writes: mut<Initialization>, state: Incoming, reports: mut<Reports>): boolean {
        const span = syntax.span(this.site);
        return writes.rewind(this.split.mark, span, reports) && writes.resume(state, headers.types(), span, reports)
            && (!this.hasFinally || writes.resume(this.changed, headers.types(), span, reports));
    }

    finish(syntax: Syntax, headers: Headers, builder: mut<BodyBuilder>, locals: mut<LocalFlow>, control: mut<Control>,
        reports: mut<Reports>): boolean {
        const live = this.resumes() && this.normal.paths !== 0;
        const writes = locals.writes;
        if (!writes.rewind(this.split.mark, syntax.span(this.site), reports)) return false;
        writes.restoreBoundary(this.split);
        if (live && !this.resume(syntax, headers, writes, this.normal, reports)) return false;
        builder.decide(this.site, new Protection(headers.types().primitive("Void"), this.catches, this.finalizes, this.resumes(), live));
        control.section(null, live);
        return true;
    }
}

export function abandoned(handler: Handler | null, loop: NodeId | null): NodeId | null {
    let current = handler;
    while (current !== null && !current.intercepts(loop)) {
        if (loop !== null && loop.index() > current.site.index()) break;
        const owner = current.protectedOwner();
        if (owner !== null) return owner;
        current = current.parent;
    }
    return null;
}

export function intercept(handler: Handler | null, target: NodeId | null): Handler | null {
    let current = handler;
    while (current !== null && !current.intercepts(target)) current = current.parent;
    return current;
}
