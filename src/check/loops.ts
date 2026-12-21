import type { DeclarationId, NodeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import type { HeaderMark, Headers } from "../signatures/headers.js";
import type { Bindings } from "../binding/scopes.js";
import type { Syntax } from "../syntax/tree.js";
import type { Control } from "./control.js";
import { intercept } from "./handlers.js";
import { type BodyBuilder, type BodyMark, type CheckedScopes, Completion, ScopeExits } from "./contexts.js";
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
    readonly transfers: uint32;

    constructor(iteration: Iteration, builder: BodyBuilder, headers: Headers, reports: mut<Reports>,
        scopes: CheckedScopes | null, locals: LocalFlow) {
        const handler = intercept(locals.handler, null);
        this.transfers = handler === null ? 0 : rowCount(handler.transfers);
        this.iteration = iteration;
        this.decisions = builder.mark();
        this.obligations = headers.mark();
        this.diagnostics = reports.beginFlow();
        this.releases = scopes === null ? 0 : scopes.releaseCount();
    }
}

export class Repetition {
    readonly node: NodeId;
    readonly previous: List<Completion>;
    exits: List<Completion>;
    private initialStop: NodeId | null;
    private before: boolean;
    private initialValid: boolean;
    private round: Round | null;
    valid: boolean;

    constructor(node: NodeId, previous: List<Completion>) {
        this.exits = createList<Completion>();
        this.initialStop = null;
        this.before = true;
        this.initialValid = true;
        this.round = null;
        this.valid = true;
        this.node = node;
        this.previous = previous;
    }

    start(this: mut<Repetition>, syntax: Syntax, bindings: Bindings, headers: mut<Headers>, owner: DeclarationId,
        control: mut<Control>, builder: mut<BodyBuilder>, locals: mut<LocalFlow>, cursor: mut<Statement>, ranges: mut<CheckedScopes> | null,
        reports: mut<Reports>): boolean {
        const writes = locals.writes;
        const node = this.node;
        const site = syntax.span(node);
        if (this.before) {
            const initial = syntax.loopInitializer(node);
            if (initial !== null) {
                if (cursor.suspended === null) writes.enter(control.live());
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
            if (this.initialStop !== null && control.live()) appendRow(this.exits, new Completion("NoReturn", this.initialStop,
                null));
            const iteration = writes.beginIteration(syntax.loopBody(node), site, reports);
            if (iteration === null) return false;
            this.round = new Round(iteration, builder, headers, reports, ranges, locals);
            writes.enter(reached);
        }
        const iteration = this.round.iteration;
        const result = checkStatement(syntax, bindings, headers, owner, builder, node, locals, cursor, reports, null);
        if (cursor.suspended !== null || reports.stopped() || builder.preparation.pending()) return false;
        if (result === null) this.valid = false;
        if (result === "NoReturn" && reached) appendRow(this.exits, new Completion("NoReturn", node, null));
        const action = builder.action(node);
        const branch = action !== null && action.kind === "Branch" ? action : null;
        control.open(this.initialStop !== null, branch === null ? "Either" : branch.outcome, locals.pendingTruth());
        const types = headers.types();
        if (control.skips()) {
            const mark = writes.mark();
            if (!applyEdge(writes, types, branch === null ? null : branch.refinement, false, site, reports)
                || !writes.arrive(iteration, iteration.exits, types, site, reports)
                || !writes.rewind(mark, site, reports)) return false;
        }
        return applyEdge(writes, types, branch === null ? null : branch.refinement, true, site, reports);
    }

    transfer(this: mut<Repetition>, syntax: Syntax, headers: Headers, locals: LocalFlow, jump: Completion,
        reports: mut<Reports>): boolean {
        if (this.round === null) throw new Error("Transfer outside an iteration");
        const loop = this.round.iteration;
        const incoming = jump.kind === "Break" ? loop.exits : loop.steps;
        return locals.writes.arrive(loop, incoming, headers.types(), syntax.span(jump.source), reports);
    }

    finish(this: mut<Repetition>, syntax: Syntax, bindings: Bindings, headers: mut<Headers>, owner: DeclarationId,
        control: mut<Control>, builder: mut<BodyBuilder>, locals: mut<LocalFlow>, cursor: mut<Statement>, ranges: mut<CheckedScopes> | null,
        reports: mut<Reports>): "Repeat" | "Done" | null {
        const round = this.round;
        if (round === null) throw new Error("Missing iteration");
        const writes = locals.writes;
        const loop = round.iteration;
        const site = syntax.span(this.node);
        const types = headers.types();
        if (cursor.suspended === null) {
            if (control.live() && !writes.arrive(loop, loop.steps, types, site, reports)) return null;
            if (!writes.rewind(loop.mark, site, reports) || !writes.resume(loop.steps, types, site, reports)) return null;
        }
        let backLive = control.stepLive();
        const step = syntax.loopStep(this.node);
        if (step !== null) {
            if (cursor.suspended === null) writes.enter(backLive);
            const completion = checkStatement(syntax, bindings, headers, owner, builder, step, locals, cursor, reports, null);
            if (cursor.suspended !== null || reports.stopped() || builder.preparation.pending()) return null;
            if (completion === null) this.valid = false;
            if (backLive && completion === "NoReturn") {
                appendRow(this.exits, new Completion("NoReturn", step, null));
                backLive = false;
            }
        }
        const back = new Incoming();
        if (backLive && !writes.arrive(loop, back, types, site, reports)) return null;
        if (!writes.rewind(loop.mark, site, reports)) return null;
        const status = writes.feedback(loop, back, types, site, reports);
        if (status === null || !reports.settleFlow(round.diagnostics, status === "Ready")) return null;
        if (status === "Cycle") {
            this.valid = false;
            const choices = writes.choices();
            if (choices === null || !choices.diagnose(reports)) return null;
        }
        if (status === "Ready" && !writes.resume(loop.exits, types, site, reports)) return null;
        if (!writes.endIteration(loop, status === "Repeat", site, reports)) return null;
        this.round = null;
        if (status === "Repeat") {
            const end = syntax.subtreeEnd(this.node);
            if (!reports.admitWork("flow", end - this.node.index(), site)) return null;
            builder.rewind(round.decisions);
            headers.rewind(round.obligations);
            locals.forgetConstants();
            if (ranges !== null) ranges.rewind(syntax, bindings, this.node, round.releases);
            const handler = intercept(locals.handler, null);
            if (handler !== null) handler.rewind(round.transfers);
            this.exits = createList<Completion>();
            control.close(true);
            return "Repeat";
        }
        if (!reports.admitWork("flow", rowCount(this.exits), site)) return null;
        const scope = syntax.kind(this.node) === "For" && !builder.preparation.trial() ? createList<Completion>() : null;
        for (let index: uint32 = 0; index < rowCount(this.exits); index += 1) {
            const edge = rowAt(this.exits, index);
            if (edge.kind === "Continue") continue;
            if (scope !== null) appendRow(scope, edge);
            if (edge.kind !== "Break") appendRow(this.previous, edge);
        }
        if (scope !== null) {
            if (ranges === null) throw new Error("Missing loop scope");
            if (control.skips() && locals.resources !== null && !locals.resources.check(syntax, writes,
                this.node, this.node, reports, null, null)) this.valid = false;
            ranges.store(bindings.scopeOf(this.node), new ScopeExits(this.node, 0, scope, control.skips(), locals.resources === null ? null : locals.resources.leave(this.node)));
        }
        control.close(false);
        if (scope !== null && control.live() && !writes.leaveScope(syntax, this.node, reports)) {
            if (reports.stopped()) return null;
            this.valid = false;
        }
        return "Done";
    }
}
