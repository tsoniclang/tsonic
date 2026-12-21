import type { DeclarationId, NodeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { rowCount } from "../platform/list.js";
import type { HeaderMark, Headers } from "../signatures/headers.js";
import type { Bindings } from "../binding/scopes.js";
import type { Syntax } from "../syntax/tree.js";
import type { Control } from "./control.js";
import { type BodyBuilder, type BodyMark, Completion, type ExitStreamId } from "./contexts.js";
import { checkStatement, type Statement } from "./statements.js";
import { Incoming, type Iteration } from "./initialization.js";
import type { LocalFlow } from "./locals.js";
import { applyEdge } from "./refinement.js";

class Round {
    readonly iteration: Iteration;
    readonly decisions: BodyMark;
    readonly obligations: HeaderMark;
    readonly diagnostics: uint32;
    readonly releases: uint32;
    readonly streams: uint32;
    readonly transfers: uint32;

    constructor(iteration: Iteration, builder: BodyBuilder, headers: Headers, reports: mut<Reports>, locals: LocalFlow) {
        const handler = locals.handlers.intercept(null);
        this.transfers = handler === null ? 0 : rowCount(locals.handlers.at(handler).transfers);
        this.iteration = iteration;
        this.decisions = builder.mark();
        this.obligations = headers.mark();
        this.diagnostics = reports.beginFlow();
        this.releases = builder.activeScopes().releaseCount();
        this.streams = builder.activeScopes().streamCount();
    }
}

export class Repetition {
    readonly node: NodeId;
    readonly previous: ExitStreamId;
    readonly exits: ExitStreamId;
    private initialStop: NodeId | null;
    private before: boolean;
    private initialValid: boolean;
    private round: Round | null;
    valid: boolean;

    constructor(node: NodeId, previous: ExitStreamId, exits: ExitStreamId) {
        this.exits = exits;
        this.initialStop = null;
        this.before = true;
        this.initialValid = true;
        this.round = null;
        this.valid = true;
        this.node = node;
        this.previous = previous;
    }

    start(this: mut<Repetition>, syntax: Syntax, bindings: Bindings, headers: mut<Headers>, owner: DeclarationId,
        control: mut<Control>, builder: mut<BodyBuilder>, locals: mut<LocalFlow>, cursor: mut<Statement>,
        reports: mut<Reports>): boolean {
        const node = this.node;
        const site = syntax.span(node);
        if (this.before) {
            const initial = syntax.loopInitializer(node);
            if (initial !== null) {
                if (cursor.suspended === null) locals.writes.enter(control.live());
                const completion = checkStatement(syntax, bindings, headers, owner, builder, initial, locals, cursor, reports,
                    null);
                if (cursor.suspended !== null || reports.stopped() || builder.preparation.pending()) return false;
                this.initialValid = completion !== null;
                if (completion === "NoReturn") this.initialStop = initial;
            }
            this.before = false;
        }
        const reached = control.live() && this.initialStop === null;
        if (this.round === null) {
            this.valid = this.initialValid;
            if (this.initialStop !== null && control.live()) builder.editScopes().record(this.exits, new Completion("NoReturn", this.initialStop,
                null));
            const iteration = locals.writes.beginIteration(syntax.loopBody(node), site, reports);
            if (iteration === null) return false;
            this.round = new Round(iteration, builder, headers, reports, locals);
            locals.writes.enter(reached);
        }
        const iteration = this.round.iteration;
        const result = checkStatement(syntax, bindings, headers, owner, builder, node, locals, cursor, reports, null);
        if (cursor.suspended !== null || reports.stopped() || builder.preparation.pending()) return false;
        if (result === null) this.valid = false;
        if (result === "NoReturn" && reached) builder.editScopes().record(this.exits, new Completion("NoReturn", node, null));
        const action = builder.action(node);
        const branch = action !== null && action.kind === "Branch" ? action : null;
        control.open(syntax, this.initialStop !== null, branch === null ? "Either" : branch.outcome, locals.pendingTruth());
        const types = headers.types();
        if (control.skips()) {
            const mark = locals.writes.mark();
            if (!applyEdge(locals.writes, types, branch === null ? null : branch.refinement, false, site, reports)
                || !locals.writes.arrive(iteration, iteration.exits, types, site, reports)
                || !locals.writes.rewind(mark, site, reports)) return false;
        }
        return applyEdge(locals.writes, types, branch === null ? null : branch.refinement, true, site, reports);
    }

    transfer(this: mut<Repetition>, syntax: Syntax, headers: Headers, locals: LocalFlow, jump: Completion,
        reports: mut<Reports>): boolean {
        if (this.round === null) throw new Error("Transfer outside an iteration");
        const loop = this.round.iteration;
        const incoming = jump.kind === "Break" ? loop.exits : loop.steps;
        return locals.writes.arrive(loop, incoming, headers.types(), syntax.span(jump.source), reports);
    }

    finish(this: mut<Repetition>, syntax: Syntax, bindings: Bindings, headers: mut<Headers>, owner: DeclarationId,
        control: mut<Control>, builder: mut<BodyBuilder>, locals: mut<LocalFlow>, cursor: mut<Statement>,
        reports: mut<Reports>): "Repeat" | "Done" | null {
        const round = this.round;
        if (round === null) throw new Error("Missing iteration");
        const loop = round.iteration;
        const site = syntax.span(this.node);
        const types = headers.types();
        if (cursor.suspended === null) {
            if (control.live() && !locals.writes.arrive(loop, loop.steps, types, site, reports)) return null;
            if (!locals.writes.rewind(loop.mark, site, reports) || !locals.writes.resume(loop.steps, types, site, reports)) return null;
        }
        let backLive = control.stepLive();
        const step = syntax.loopStep(this.node);
        if (step !== null) {
            if (cursor.suspended === null) locals.writes.enter(backLive);
            const completion = checkStatement(syntax, bindings, headers, owner, builder, step, locals, cursor, reports, null);
            if (cursor.suspended !== null || reports.stopped() || builder.preparation.pending()) return null;
            if (completion === null) this.valid = false;
            if (backLive && completion === "NoReturn") {
                builder.editScopes().record(this.exits, new Completion("NoReturn", step, null));
                backLive = false;
            }
        }
        const back = new Incoming();
        if (backLive && !locals.writes.arrive(loop, back, types, site, reports)) return null;
        if (!locals.writes.rewind(loop.mark, site, reports)) return null;
        const status = locals.writes.feedback(loop, back, types, site, reports);
        if (status === null || !reports.settleFlow(round.diagnostics, status === "Ready")) return null;
        if (status === "Cycle") {
            this.valid = false;
            const choices = locals.writes.choices();
            if (choices === null || !choices.diagnose(reports)) return null;
        }
        if (status === "Ready" && !locals.writes.resume(loop.exits, types, site, reports)) return null;
        if (!locals.writes.endIteration(loop, status === "Repeat", site, reports)) return null;
        if (status === "Repeat") {
            const end = syntax.subtreeEnd(this.node);
            if (!reports.admitWork("flow", end - this.node.index(), site)) return null;
            builder.rewind(round.decisions);
            headers.rewind(round.obligations);
            locals.forgetConstants();
            if (!builder.preparation.trial()) builder.editScopes().rewind(syntax, bindings, this.node, round.releases);
            const handler = locals.handlers.intercept(null);
            if (handler !== null) locals.handlers.edit(handler).rewind(round.transfers);
            builder.editScopes().restart(this.exits, round.streams);
            this.round = null;
            control.close(true);
            return "Repeat";
        }
        this.round = null;
        const terminals = builder.activeScopes().terminalCount(this.exits);
        if (!reports.admitWork("flow", terminals, site)) return null;
        const scope = syntax.kind(this.node) === "For" && !builder.preparation.trial() ? builder.editScopes().openStream() : null;
        for (let index: uint32 = 0; index < terminals; index += 1) {
            const edge = builder.activeScopes().terminal(this.exits, index);
            if (edge.kind === "Continue") continue;
            if (scope !== null) builder.editScopes().record(scope, edge);
            if (edge.kind !== "Break") builder.editScopes().record(this.previous, edge);
        }
        if (scope !== null) {
            if (control.skips() && locals.resources !== null && !locals.resources.check(syntax, types, locals.writes,
                this.node, this.node, reports, null, null)) this.valid = false;
            builder.editScopes().store(bindings.scopeOf(this.node), this.node, 0, scope, control.skips(),
                locals.resources === null ? null : locals.resources.leave(this.node));
        }
        control.close(false);
        if (scope !== null && control.live() && !locals.writes.leaveScope(syntax, this.node, reports)) {
            if (reports.stopped()) return null;
            this.valid = false;
        }
        return "Done";
    }
}
