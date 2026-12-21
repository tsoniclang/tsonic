import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { applyCaptures, capturesRestored, summarizeCaptures } from "./captures.js";
import { type BodyBuilder, type CheckedScopes, Completion, ScopeExits } from "./contexts.js";
import { Control } from "./control.js";
import { Handler, abandoned, intercept } from "./handlers.js";
import { releaseFailure, Resources } from "./release.js";
import { checkResult } from "./expressions.js";
import { Initialization, type Split } from "./initialization.js";
import { ArrowBody, LocalFlow } from "./locals.js";
import { Repetition } from "./loops.js";
import { Jump } from "./operations.js";
import { applyEdge } from "./refinement.js";
import { checkStatement, Statement } from "./statements.js";

class BlockScan {
    readonly control: Control;
    readonly loops = new List<Repetition>();
    readonly branches = new List<Split>();
    exits = new List<Completion>();
    retry: Repetition | null = null;
    valid = true;

    constructor(syntax: Syntax, root: NodeId) {
        this.control = new Control(syntax, root);
    }

    reject(this: mut<BlockScan>): void {
        const depth = this.loops.count();
        if (depth === 0) this.valid = false;
        else this.loops.at(depth - 1).valid = false;
    }
}

class Invocation {
    readonly root: NodeId;
    readonly cursor = new Statement();
    readonly locals: LocalFlow;
    readonly scan: BlockScan | null;

    constructor(syntax: Syntax, bindings: Bindings, headers: Headers, builder: BodyBuilder,
        owner: DeclarationId, root: NodeId, site: NodeId | null, creator: Initialization | null) {
        this.root = root;
        this.scan = syntax.kind(root) === "Block" ? new BlockScan(syntax, root) : null;
        const constructor = site === null && syntax.kind(bindings.definition(owner)) === "Constructor";
        const flow = new Initialization(constructor ? bindings.parent(owner) : null, syntax, site, creator);
        if (site === null) this.locals = new LocalFlow(flow);
        else {
            const closure = builder.action(site);
            if (closure?.kind !== "Closure") throw new Error("Missing closure");
            this.locals = new LocalFlow(flow, new ArrowBody(site, headers.types().resultType(closure.type)));
        }
    }
}

export function checkInvocation(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    owner: DeclarationId, root: NodeId, site: NodeId | null, scopes: mut<CheckedScopes> | null,
    requests: mut<List<NodeId>> | null, reports: mut<Reports>): boolean {
    const creators = new List<Invocation>();
    let frame = new Invocation(syntax, bindings, headers, builder, owner, root, site, null);
    const definition = bindings.definition(owner);
    if (site === null && syntax.functionModifier(definition) !== null) {
        const count = syntax.parameterCount(definition);
        if (!reports.admitWork("flow", count, syntax.span(definition))) return false;
        for (let slot: uint32 = 0; slot < count; slot += 1) frame.locals.writes.establish(syntax.parameter(definition, slot));
    }
    while (true) {
        const arrow = frame.locals.arrow;
        if (scopes !== null && !builder.preparation.trial() && frame.locals.resources === null) {
            const resources = new Resources(scopes, arrow?.site ?? definition, headers.types());
            if (!resources.start(syntax, bindings, headers, builder, owner, frame.locals.writes, reports)) return false;
            frame.locals.resources = resources;
            if (arrow === null && bindings.decorator(owner)?.kind === "DropDecorator"
                && !builder.failures.protect(syntax, root, syntax.span(definition), "Drop", reports)) return false;
        }
        const valid = frame.scan === null
            ? checkStatement(syntax, bindings, headers, owner, builder, frame.root, frame.locals, frame.cursor,
                reports, arrow === null ? requests : null) !== null
                && (arrow === null || checkResult(syntax, builder, headers.types(),
                    syntax.arrowResult(arrow.site) ?? arrow.site, frame.root, arrow.result, reports))
                && capturesRestored(syntax, bindings, frame.locals, frame.root, reports)
                && (frame.locals.resources === null || frame.locals.resources.check(syntax, frame.locals.writes,
                    arrow?.site ?? definition, frame.root, reports, null))
            : checkBlock(syntax, bindings, headers, builder, owner, frame, frame.scan, scopes, reports);
        if (reports.stopped() || builder.preparation.pending()) return false;
        const next = frame.cursor.suspended;
        if (next !== null) {
            creators.append(frame);
            frame = new Invocation(syntax, bindings, headers, builder, owner, syntax.arrowBody(next), next, frame.locals.writes);
            continue;
        }
        if (creators.count() === 0) return valid;
        frame = creators.pop();
        if (arrow === null || frame.cursor.suspended?.index() !== arrow.site.index()) throw new Error("Missing creator");
        frame.cursor.failed = !valid;
        if (valid && !builder.preparation.trial() && bindings.captureCount(arrow.site) !== 0) {
            frame.cursor.checkPlaces = true;
            frame.cursor.failed = !summarizeCaptures(syntax, bindings, headers, builder, owner, arrow.site, reports)
                || !applyCaptures(syntax, bindings, headers, builder, owner, arrow.site, frame.locals, reports);
        }
        if (reports.stopped() || builder.preparation.pending()) return false;
    }
}

function dispatch(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>, locals: mut<LocalFlow>, scan: mut<BlockScan>,
    definition: NodeId, exit: Completion, reports: mut<Reports>): boolean {
    const writes = locals.writes;
    const jump = exit.kind === "Break" || exit.kind === "Continue";
    const target = jump ? scan.control.loop() : null;
    const abandonedOwner = abandoned(locals.handler, target);
    if (exit.kind === "Throw" && abandonedOwner !== null && locals.resources !== null) {
        if (!builder.failures.protect(syntax, exit.source, syntax.span(abandonedOwner), "Disposal", reports)) return false;
    } else if (abandonedOwner !== null) {
        reports.report(Finding.release("FINISH02", syntax.span(exit.source), syntax.span(abandonedOwner)));
        scan.reject();
    }
    const recipient = intercept(locals.handler, target);
    const boundary = recipient?.site ?? (target === null ? definition
        : exit.kind === "Break" ? target : syntax.loopBody(target));
    if (exit.kind === "Throw") {
        if (locals.resources !== null && !releaseFailure(syntax, builder, locals, exit.source, boundary, reports)) return false;
    } else if (!writes.holes.complete(boundary, syntax.span(exit.source), reports)
        || (locals.resources !== null && !locals.resources.check(syntax, writes, boundary, exit.source, reports, null))) scan.reject();
    if (recipient !== null) return recipient.route(syntax, headers, writes, exit, reports);
    const site = syntax.span(exit.source);
    if (exit.kind === "Break" || exit.kind === "Continue") {
        const current = scan.loops.at(scan.loops.count() - 1);
        scan.control.resumeJump(exit.kind);
        return current.transfer(syntax, headers, locals, exit, reports);
    }
    if (exit.kind === "Return" && (!writes.complete(syntax, bindings, exit.source, reports)
        || (writes.loans !== null && !writes.loans.require(syntax, writes, exit.source, site, reports)))) scan.reject();
    if (!capturesRestored(syntax, bindings, locals, exit.source, reports)) scan.reject();
    return !reports.stopped();
}

function handle(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>, locals: mut<LocalFlow>,
    scan: mut<BlockScan>, definition: NodeId, reports: mut<Reports>): boolean {
    const handler = locals.handler;
    if (handler === null) throw new Error("Missing handler");
    const previous = scan.control.handler().body;
    const step = handler.beginSection(syntax, headers, builder, locals.writes, scan.control, reports);
    if (step === null) return false;
    if (step === "Continue") {
        const caught = syntax.catchParameter(handler.site);
        if (caught !== null && previous.index() === syntax.tryBody(handler.site).index() && scan.control.live()
            && locals.resources !== null && !locals.resources.register(syntax, bindings, headers, builder,
                caught, headers.types().errorType(), "Binding", scan.control.handler().body, reports)) return false;
        return true;
    }
    locals.handler = handler.parent;
    scan.exits = handler.outer;
    if (handler.resumes()) {
        if (!reports.admitWork("flow", handler.transfers.count(), syntax.span(handler.site))) return false;
        for (let index: uint32 = 0; index < handler.transfers.count(); index += 1) {
            const transfer = handler.transfers.at(index);
            if (!handler.resume(syntax, headers, locals.writes, transfer.state, reports)) return false;
            locals.writes.enter(true);
            if (!dispatch(syntax, bindings, headers, builder, locals, scan, definition, transfer.exit, reports)) return false;
        }
    }
    const protectedExit = syntax.catchBody(handler.site) === null ? null : syntax.tryBody(handler.site);
    const finalizer = syntax.finallyBody(handler.site);
    if (!reports.admitWork("flow", handler.exits.count(), syntax.span(handler.site))) return false;
    for (let index: uint32 = 0; index < handler.exits.count(); index += 1) {
        const exit = handler.exits.at(index);
        if (exit.kind === "Throw" && protectedExit !== null && exit.source.index() < syntax.subtreeEnd(protectedExit)) continue;
        if (exit.kind !== "NoReturn" && !handler.resumes() && finalizer !== null && exit.source.index() < finalizer.index()) continue;
        scan.exits.append(exit);
    }
    return handler.finish(syntax, headers, builder, locals, scan.control, reports);
}

function checkBlock(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>, id: DeclarationId,
    frame: mut<Invocation>, scan: mut<BlockScan>, ranges: mut<CheckedScopes> | null, reports: mut<Reports>): boolean {
    const block = frame.root;
    const locals = frame.locals;
    const cursor = frame.cursor;
    const writes = locals.writes;
    const definition = locals.arrow?.site ?? bindings.definition(id);
    const resultKind = headers.types().kind(locals.arrow?.result ?? headers.bodyResult(id));
    const control = scan.control;
    const loops = scan.loops;
    const branches = scan.branches;
    while (true) {
        const point = control.point();
        if (point === "End") break;
        if (point === "Protect") {
            const handler = new Handler(syntax, control.statement(), locals, scan.exits);
            locals.handler = handler;
            scan.exits = handler.exits;
            control.protect();
            continue;
        }
        if (point === "Handler") {
            if (!handle(syntax, bindings, headers, builder, locals, scan, definition, reports)) return false;
            continue;
        }
        if (point === "Open") {
            const loop: Repetition = scan.retry ?? new Repetition(control.statement(), scan.exits);
            scan.retry = loop;
            if (!loop.start(syntax, bindings, headers, id, control, builder, locals, cursor, ranges, reports)) return false;
            scan.retry = null;
            loops.append(loop);
            scan.exits = loop.exits;
            continue;
        }
        if (point === "Back") {
            const loop = loops.at(loops.count() - 1);
            const outcome = loop.finish(syntax, bindings, headers, id, control, builder, locals, cursor, ranges, reports);
            if (outcome === null) return false;
            loops.pop();
            scan.exits = loop.previous;
            if (outcome === "Repeat") scan.retry = loop;
            else if (!loop.valid) scan.reject();
            continue;
        }
        if (point === "Enter") {
            control.enter(scan.exits.count());
            continue;
        }
        if (point === "Leave") {
            const closed = control.leave();
            if (builder.preparation.trial()) continue;
            const boundary = closed.node.index() === block.index() ? definition : locals.handler?.boundary(syntax, closed.node) ?? closed.node;
            if (control.live() && locals.resources !== null
                && !locals.resources.check(syntax, writes, boundary, closed.node, reports, null)) scan.reject();
            const cleanup = locals.resources?.leave(boundary) ?? null;
            let guard = writes.lastGuard();
            while (guard !== null && guard.index() > closed.node.index()) {
                writes.releaseGuard(guard);
                guard = writes.lastGuard();
            }
            if (control.live() && !writes.leaveScope(syntax, closed.node.index() === block.index() ? definition : closed.node, reports)) {
                if (reports.stopped()) return false;
                scan.reject();
            }
            if (ranges === null) throw new Error("Missing lexical ranges");
            ranges.store(bindings.scopeOf(closed.node), new ScopeExits(closed.node, closed.first, scan.exits, control.live(), cleanup));
            continue;
        }
        if (point === "Alternate") {
            const split = branches.at(branches.count() - 1);
            if (!writes.alternate(split, control.live(), syntax.span(control.selection()), reports)) return false;
            const action = builder.action(control.selection());
            if (action?.kind === "Branch" && !applyEdge(writes, headers.types(), action.refinement, false,
                syntax.span(control.selection()), reports)) return false;
            control.alternate();
            continue;
        }
        if (point === "Join") {
            if (!writes.join(branches.pop(), control.thenContinues(), control.live(), headers.types(), syntax.span(control.selection()), reports)) return false;
            control.join();
            continue;
        }
        const statement = control.statement();
        const form = syntax.kind(statement);
        const current = loops.count() === 0 ? null : loops.at(loops.count() - 1);
        if (form === "Break" || form === "Continue") {
            if (current === null) {
                if (!reports.report(Finding.simple("LOOP01", syntax.span(statement)))) return false;
                scan.reject();
            } else {
                builder.decide(statement, new Jump(form, headers.types().primitive("Void"), current.node));
                if (control.live()) {
                    const jump = new Completion(form, statement);
                    scan.exits.append(jump);
                    if (!dispatch(syntax, bindings, headers, builder, locals, scan, definition, jump, reports)) return false;
                }
            }
            control.advance(true, null);
            continue;
        }
        if (cursor.suspended === null) writes.enter(control.live());
        const completion = checkStatement(syntax, bindings, headers, id, builder, statement, locals, cursor, reports);
        if (cursor.suspended !== null || reports.stopped() || builder.preparation.pending()) return false;
        const accepted = completion !== null;
        const terminator = completion ?? (form === "Return" ? "Return" : "Normal");
        if (control.live() && terminator !== "Normal") {
            const exit = new Completion(terminator, statement, cursor.returned);
            if (accepted && terminator !== "NoReturn" && !dispatch(syntax, bindings, headers, builder, locals, scan, definition, exit, reports)) return false;
            scan.exits.append(exit);
        }
        if (!accepted) scan.reject();
        if (form === "If") {
            const action = builder.action(statement);
            const outcome = action?.kind === "Branch" ? action.outcome : "Either";
            branches.append(writes.split(statement));
            if (action?.kind === "Branch" && !applyEdge(writes, headers.types(), action.refinement, true,
                syntax.span(statement), reports)) return false;
            control.advance(terminator !== "Normal", outcome, locals.pendingTruth());
        } else control.advance(terminator !== "Normal", null);
    }
    if (control.live()) {
        if (!writes.complete(syntax, bindings, block, reports)
            || !capturesRestored(syntax, bindings, locals, block, reports)) scan.reject();
        if (reports.stopped()) return false;
    }
    if (control.provesFallthrough() && resultKind !== "Void") {
        const annotation = locals.arrow !== null ? syntax.arrowResult(locals.arrow.site) ?? locals.arrow.site
            : syntax.kind(definition) === "Constructor" ? definition : headers.annotation(id);
        const bodySpan = syntax.span(block);
        const end = bodySpan.end();
        if (!reports.report(Finding.fallthrough(new Span(bodySpan.key(), end - 1, end), syntax.span(annotation), resultKind))) return false;
        scan.reject();
    }
    return scan.valid;
}
