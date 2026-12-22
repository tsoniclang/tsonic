import { legacyKind, legacyLoopBody, legacyLoopInitializer, legacyLoopStep, formFor } from "../syntax/legacy.js";
import { chargeFlow } from "../diagnostics/dimensions.js";
import { actBranch } from "./action-kinds.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId } from "../syntax/node.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { rowCount } from "../platform/list.js";
import type { HeaderMark, Headers } from "../signatures/headers.js";
import type { Bindings } from "../binding/scopes.js";
import type { Syntax } from "../syntax/tree.js";
import type { Feedback } from "./dependencies.js";
import { type Control, exitBreak, exitContinue, exitNoReturn, eitherArm } from "./control.js";
import type { BodyBuilder } from "./contexts.js";
import type { BodyMark } from "./body-mark.js";
import { Completion, type ExitStreamId } from "./scope-exits.js";
import { checkStatement, type Statement } from "./statements.js";
import { Incoming } from "./flow-facts.js";
import type { LocalFlow } from "./locals.js";
import { applyEdge } from "./refinement.js";

class Round {
    steps: Incoming;
    exits: Incoming;
    readonly decisions: BodyMark;
    readonly obligations: HeaderMark;
    readonly diagnostics: uint32;
    readonly releases: uint32;
    readonly streams: uint32;
    readonly transfers: uint32;

    constructor(builder: BodyBuilder, headers: Headers, reports: mut<Reports>, locals: LocalFlow) {
        const handler = locals.handlers.intercept(null);
        this.transfers = handler === null ? 0 : rowCount(locals.handlers.at(handler).transfers);
        this.steps = new Incoming();
        this.exits = new Incoming();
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
            const initial = legacyLoopInitializer(syntax, node);
            if (initial !== null) {
                if (!cursor.paused()) locals.writes.enter(control.live());
                const completion = checkStatement(syntax, bindings, headers, owner, builder, initial, locals, cursor, reports);
                if (cursor.paused() || reports.stopped() || builder.preparation.pending()) return false;
                this.initialValid = completion !== null;
                if (completion !== null && completion.same(exitNoReturn)) this.initialStop = initial;
            }
            this.before = false;
        }
        const reached = control.live() && this.initialStop === null;
        if (this.round === null) {
            this.valid = this.initialValid;
            if (this.initialStop !== null && control.live()) builder.editScopes().record(this.exits, new Completion(exitNoReturn, this.initialStop,
                null));
            if (!locals.writes.journal.beginIteration(legacyLoopBody(syntax, node), site, reports)) return false;
            this.round = new Round(builder, headers, reports, locals);
            locals.writes.enter(reached);
        }
        const result = checkStatement(syntax, bindings, headers, owner, builder, node, locals, cursor, reports);
        if (cursor.paused() || reports.stopped() || builder.preparation.pending()) return false;
        if (result === null) this.valid = false;
        else if (result.same(exitNoReturn) && reached) {
            builder.editScopes().record(this.exits, new Completion(exitNoReturn, node, null));
        }
        const action = builder.action(node);
        const outcome = action !== null && action.kind.same(actBranch) ? builder.output.ops.branch.get(action).outcome : eitherArm;
        control.open(syntax, this.initialStop !== null, outcome, locals.pendingTruth());
        if (control.skips()) {
            const mark = locals.writes.journal.mark();
            if (action !== null && action.kind.same(actBranch)
                && !applyEdge(locals.writes, headers.types(), builder.output.ops.branch.get(action).refinement, false, site, reports)) return false;
            if (!locals.writes.journal.arrive(this.round.exits, headers.editTypes(), site, reports)
                || !locals.writes.journal.rewind(mark, site, reports)) return false;
        }
        return action === null || !action.kind.same(actBranch)
            || applyEdge(locals.writes, headers.types(), builder.output.ops.branch.get(action).refinement, true, site, reports);
    }

    transfer(this: mut<Repetition>, syntax: Syntax, headers: mut<Headers>, locals: mut<LocalFlow>, jump: Completion,
        reports: mut<Reports>): boolean {
        if (this.round === null) throw new Error("Transfer outside an iteration");
        const site = syntax.span(jump.source);
        return jump.kind.same(exitBreak) ? locals.writes.journal.arrive(this.round.exits, headers.editTypes(), site, reports)
            : locals.writes.journal.arrive(this.round.steps, headers.editTypes(), site, reports);
    }

    finish(this: mut<Repetition>, syntax: Syntax, bindings: Bindings, headers: mut<Headers>, owner: DeclarationId,
        control: mut<Control>, builder: mut<BodyBuilder>, locals: mut<LocalFlow>, cursor: mut<Statement>,
        reports: mut<Reports>): Feedback | null {
        if (this.round === null) throw new Error("Missing iteration");
        const site = syntax.span(this.node);
        if (!cursor.paused()) {
            if (control.live() && !locals.writes.journal.arrive(this.round.steps, headers.editTypes(), site, reports)) return null;
            if (!locals.writes.journal.rewindIteration(site, reports) || !locals.writes.journal.resume(this.round.steps, headers.editTypes(), site, reports)) return null;
        }
        let backLive = control.stepLive();
        const step = legacyLoopStep(syntax, this.node);
        if (step !== null) {
            if (!cursor.paused()) locals.writes.enter(backLive);
            const completion = checkStatement(syntax, bindings, headers, owner, builder, step, locals, cursor, reports);
            if (cursor.paused() || reports.stopped() || builder.preparation.pending()) return null;
            if (completion === null) this.valid = false;
            else if (backLive && completion.same(exitNoReturn)) {
                builder.editScopes().record(this.exits, new Completion(exitNoReturn, step, null));
                backLive = false;
            }
        }
        let back = new Incoming();
        if (backLive && !locals.writes.journal.arrive(back, headers.editTypes(), site, reports)) return null;
        if (!locals.writes.journal.rewindIteration(site, reports)) return null;
        const status = locals.writes.journal.feedback(back, headers.editTypes(), site, reports);
        if (status === null) return null;
        if (!status.stable()) reports.discardFlow(this.round.diagnostics);
        else if (!reports.commitFlow(this.round.diagnostics)) return null;
        if (status.cycle()) {
            this.valid = false;
            if (!locals.writes.journal.diagnoseChoices(reports)) return null;
        }
        if (status.stable() && !locals.writes.journal.resume(this.round.exits, headers.editTypes(), site, reports)) return null;
        if (!locals.writes.journal.endIteration(legacyLoopBody(syntax, this.node), status.repeat(), site, reports)) return null;
        if (status.repeat()) {
            const end = syntax.subtreeEnd(this.node);
            if (!reports.admitWork(chargeFlow, end - this.node.position, site)) return null;
            builder.rewind(this.round.decisions);
            headers.rewind(this.round.obligations);
            locals.forgetConstants();
            if (!builder.preparation.trial()) builder.editScopes().rewind(syntax, bindings, this.node, this.round.releases);
            const handler = locals.handlers.intercept(null);
            if (handler !== null) locals.handlers.edit(handler).rewind(this.round.transfers);
            builder.editScopes().restart(this.exits, this.round.streams);
            this.round = null;
            control.close(true);
            return status;
        }
        this.round = null;
        const terminals = builder.activeScopes().terminalCount(this.exits);
        if (!reports.admitWork(chargeFlow, terminals, site)) return null;
        const scope = legacyKind(syntax, this.node).same(formFor) && !builder.preparation.trial() ? builder.editScopes().openStream() : null;
        for (let index: uint32 = 0; index < terminals; index += 1) {
            const edge = builder.activeScopes().terminal(this.exits, index);
            if (edge.kind.same(exitContinue)) continue;
            if (scope !== null) builder.editScopes().record(scope, edge);
            if (!edge.kind.same(exitBreak)) builder.editScopes().record(this.previous, edge);
        }
        if (scope !== null) {
            if (control.skips() && locals.resources !== null && !locals.resources.check(syntax, headers.types(), locals.writes,
                this.node, this.node, reports, builder.failures, false, locals.exits, null)) this.valid = false;
            builder.editScopes().store(bindings.scopeOf(this.node), this.node, 0, scope, control.skips(),
                locals.resources === null ? null : locals.resources.leave(this.node));
        }
        control.close(false);
        if (scope !== null && control.live() && !locals.writes.journal.leaveScope(syntax, this.node, reports)) {
            if (reports.stopped()) return null;
            this.valid = false;
        }
        return status;
    }
}
