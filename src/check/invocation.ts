import { legacyArrowBody, legacyArrowResult, legacyCatchBody, legacyCatchParameter, legacyFinallyBody,
    legacyFunctionModifier, legacyKind, legacyLoopBody, legacyParameter, legacyParameterCount, legacyTryBody,
    formBlock, formConstructor, formIf, formModuleConstant, formReturn } from "../syntax/legacy.js";
import { typeName } from "../model/type-names.js";
import { chargeFlow } from "../diagnostics/dimensions.js";
import { issueBODY01, issueFINISH02, issueLOOP01 } from "../diagnostics/codes.js";
import { kindVoid } from "../model/type-kinds.js";
import { actBranch, actClosure } from "./action-kinds.js";
import { disposalRisk, dropRisk } from "./failures.js";
import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { Span } from "../source/span.js";
import { move, Error, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../base/stack.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { applyCaptures, summarizeCaptures } from "./captures.js";
import type { BodyBuilder } from "./contexts.js";
import { Completion, type ExitStreamId } from "./scope-exits.js";
import { alternateBranch, backEdge, Control, endBody, enterBlock, handleSection, joinBranch, leaveBlock, nextSource,
    openLoop, startTry, jumpExit, exitThrow, exitBreak, exitNormal, exitReturn, exitNoReturn, eitherArm } from "./control.js";
import { bindingRelease } from "./release-profile.js";
import { releaseFailure, Resources } from "./release.js";
import { Initialization } from "./initialization.js";
import type { Split } from "./flow-facts.js";
import { ArrowBody, LocalFlow } from "./locals.js";
import { Repetition } from "./loops.js";
import { applyEdge } from "./refinement.js";
import { checkStatement, Statement } from "./statements.js";
import { inspectArguments } from "./argument-preview.js";

class BlockScan {
    control: Control;
    loops: List<Repetition>;
    branches: List<Split>;
    exits: ExitStreamId;
    valid: boolean;

    constructor(syntax: Syntax, root: NodeId, exits: ExitStreamId) {
        this.loops = createList<Repetition>();
        this.branches = createList<Split>();
        this.exits = exits;
        this.valid = true;
        this.control = new Control(syntax, root);
    }

    reject(this: mut<BlockScan>): void {
        const depth = rowCount(this.loops);
        if (depth === 0) this.valid = false;
        else editRow(this.loops, depth - 1).valid = false;
    }
}

export class Invocation {
    readonly root: NodeId;
    cursor: Statement;
    locals: LocalFlow;
    scan: BlockScan | null;

    constructor(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
        owner: DeclarationId, root: NodeId, site: NodeId | null) {
        this.cursor = new Statement(site === null && legacyKind(syntax, bindings.definition(owner)).same(formModuleConstant));
        this.root = root;
        this.scan = legacyKind(syntax, root).same(formBlock) ? new BlockScan(syntax, root, builder.editScopes().openStream()) : null;
        const constructor = site === null && legacyKind(syntax, bindings.definition(owner)).same(formConstructor);
        let arrow: ArrowBody | null = null;
        if (site !== null) {
            const closure = builder.action(site);
            if (closure === null || !closure.kind.same(actClosure)) throw new Error("Missing closure");
            arrow = new ArrowBody(site, headers.types().resultType(closure.type));
        }
        this.locals = new LocalFlow(syntax, constructor ? bindings.parent(owner) : null, arrow);
    }
}

export function checkInvocation(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    owner: DeclarationId, root: NodeId, site: NodeId | null, reports: mut<Reports>): boolean {
    let frame = new Invocation(syntax, bindings, headers, builder, owner, root, site);
    const definition = bindings.definition(owner);
    if (site === null && legacyFunctionModifier(syntax, definition) !== null) {
        const count = legacyParameterCount(syntax, definition);
        if (!reports.admitWork(chargeFlow, count, syntax.span(definition))) return false;
        for (let slot: uint32 = 0; slot < count; slot += 1) frame.locals.writes.journal.establish(legacyParameter(syntax, definition, slot));
    }
    while (true) {
        const arrow = frame.locals.arrow === null ? null : frame.locals.arrow.site;
        if (!builder.preparation.trial() && frame.locals.resources === null) {
            frame.locals.resources = new Resources(arrow ?? definition);
            if (!frame.locals.resources.start(syntax, bindings, headers, builder, owner, frame.locals.writes, reports)) return false;
            if (arrow === null && bindings.hasDropDecorator(owner)
                && !builder.failures.protect(syntax, root, syntax.span(definition), dropRisk, reports)) return false;
        }
        let valid: boolean;
        if (frame.scan === null) {
            const exit = checkStatement(syntax, bindings, headers, owner, builder, frame.root, frame.locals, frame.cursor, reports);
            valid = exit !== null;
            if (exit !== null && !exit.same(exitNoReturn)) {
                const boundary = arrow ?? definition;
                valid = frame.locals.writes.holes().complete(boundary, syntax.span(frame.root), reports)
                    && (frame.locals.resources === null || frame.locals.resources.check(syntax, headers.types(), frame.locals.writes,
                        boundary, frame.root, reports, builder.failures, false, frame.locals.exits, null));
            }
        } else valid = checkBlock(syntax, bindings, headers, builder, owner, frame.root, frame.locals, frame.cursor, frame.scan, reports);
        if (reports.stopped() || builder.preparation.pending()) return false;
        if (frame.cursor.inspect) {
            frame = inspectArguments(syntax, bindings, headers, owner, builder, move(frame), reports);
            if (reports.stopped() || builder.preparation.pending()) return false;
            continue;
        }
        const next = frame.cursor.suspended;
        if (next !== null) {
            const creators = Initialization.suspend(move(frame));
            frame = new Invocation(syntax, bindings, headers, builder, owner, legacyArrowBody(syntax, next), next);
            frame.locals.writes.restoreCreators(move(creators));
            continue;
        }
        const parent = Initialization.resume(move(frame));
        if (parent === null) return valid;
        frame = move(parent);
        if (arrow === null || frame.cursor.suspended === null || frame.cursor.suspended.position !== arrow.position) throw new Error("Missing creator");
        frame.cursor.failed = !valid;
        if (valid && !builder.preparation.trial() && bindings.captureCount(arrow) !== 0) {
            frame.cursor.checkPlaces = true;
            frame.cursor.failed = !summarizeCaptures(syntax, bindings, headers, builder, owner, arrow, reports)
                || !applyCaptures(syntax, bindings, headers, builder, owner, arrow, frame.locals, reports);
        }
        if (reports.stopped() || builder.preparation.pending()) return false;
    }
}

function dispatch(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>, locals: mut<LocalFlow>, scan: mut<BlockScan>,
    definition: NodeId, exit: Completion, reports: mut<Reports>): boolean {
    const jump = exit.kind.jumps();
    const target = jump ? scan.control.loop() : null;
    const abandonedOwner = locals.handlers.abandoned(target);
    if (exit.kind.same(exitThrow) && abandonedOwner !== null && locals.resources !== null) {
        if (!builder.failures.protect(syntax, exit.source, syntax.span(abandonedOwner), disposalRisk, reports)) return false;
    } else if (abandonedOwner !== null) {
        reports.report(Finding.plain(issueFINISH02, syntax.span(exit.source), syntax.span(abandonedOwner)));
        scan.reject();
    }
    const recipient = locals.handlers.intercept(target);
    const boundary = recipient === null ? (target === null ? definition
        : exit.kind.same(exitBreak) ? target : legacyLoopBody(syntax, target)) : locals.handlers.at(recipient).site;
    if (exit.kind.same(exitThrow)) {
        if (locals.resources !== null && !releaseFailure(syntax, headers.types(), builder, locals, exit.source, boundary, reports, null)) return false;
    } else if (!locals.writes.holes().complete(boundary, syntax.span(exit.source), reports)
        || (locals.resources !== null && !locals.resources.check(syntax, headers.types(), locals.writes, boundary, exit.source, reports,
            builder.failures, false, locals.exits, null))) scan.reject();
    if (recipient !== null) return locals.handlers.edit(recipient).route(syntax, headers, locals.writes, exit, reports, locals.exits, null);
    const site = syntax.span(exit.source);
    if (jump) {
        let current = editLast(scan.loops);
        scan.control.resumeJump(exit.kind);
        return current.transfer(syntax, headers, locals, exit, reports);
    }
    if (exit.kind.same(exitReturn) && (!locals.writes.complete(syntax, bindings, exit.source, reports)
        || (locals.writes.loans !== null && !locals.writes.loans.require(syntax, locals.writes, exit.source, site, reports, null, false)))) scan.reject();
    return !reports.stopped();
}

function handle(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>, locals: mut<LocalFlow>,
    scan: mut<BlockScan>, definition: NodeId, reports: mut<Reports>): boolean {
    const depth = locals.handlers.count();
    if (depth === 0) throw new Error("Missing handler");
    const previous = scan.control.handler().body;
    const entered = locals.handlers.edit(depth - 1).beginSection(syntax, headers, builder, locals.writes, scan.control, reports);
    if (entered === null) return false;
    if (entered) {
        const site = locals.handlers.at(depth - 1).site;
        const caught = legacyCatchParameter(syntax, site);
        if (caught !== null && previous.position === legacyTryBody(syntax, site).position && scan.control.live()
            && locals.resources !== null) {
            const error = headers.editTypes().errorType();
            if (!locals.resources.register(syntax, bindings, headers, builder,
                caught, error, bindingRelease, scan.control.handler().body, reports)) return false;
        }
        return true;
    }
    const handler = locals.handlers.close();
    const inner = scan.exits;
    scan.exits = handler.outer;
    if (handler.resumes()) {
        if (!reports.admitWork(chargeFlow, rowCount(handler.transfers), syntax.span(handler.site))) return false;
        for (let index: uint32 = 0; index < rowCount(handler.transfers); index += 1) {
            const transfer = rowAt(handler.transfers, index);
            if (!handler.resume(syntax, headers, locals.writes, transfer.state, reports)) return false;
            locals.writes.enter(true);
            if (!dispatch(syntax, bindings, headers, builder, locals, scan, definition, transfer.exit, reports)) return false;
        }
    }
    const protectedExit = legacyCatchBody(syntax, handler.site) === null ? null : legacyTryBody(syntax, handler.site);
    const finalizer = legacyFinallyBody(syntax, handler.site);
    const terminals = builder.activeScopes().terminalCount(inner);
    if (!reports.admitWork(chargeFlow, terminals, syntax.span(handler.site))) return false;
    for (let index: uint32 = 0; index < terminals; index += 1) {
        const exit = builder.activeScopes().terminal(inner, index);
        if (exit.kind.same(exitThrow) && protectedExit !== null && exit.source.position < syntax.subtreeEnd(protectedExit)) continue;
        if (!exit.kind.same(exitNoReturn) && !handler.resumes() && finalizer !== null && exit.source.position < finalizer.position) continue;
        builder.editScopes().record(scan.exits, exit);
    }
    return handler.finish(syntax, headers, builder, locals.writes, scan.control, reports);
}

function checkBlock(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>, id: DeclarationId,
    block: NodeId, locals: mut<LocalFlow>, cursor: mut<Statement>, scan: mut<BlockScan>,
    reports: mut<Reports>): boolean {
    const definition = locals.arrow === null ? bindings.definition(id) : locals.arrow.site;
    const result = locals.arrow === null ? headers.declaredBodyResult(syntax, id) : locals.arrow.result;
    const resultKind = headers.types().kind(result);
    while (true) {
        const point = scan.control.point(syntax);
        if (point.same(endBody)) break;
        if (point.same(startTry)) {
            locals.handlers.open(syntax, scan.control.statement(), locals.writes, scan.exits);
            scan.exits = builder.editScopes().openStream();
            scan.control.protect(syntax);
            continue;
        }
        if (point.same(handleSection)) {
            if (!handle(syntax, bindings, headers, builder, locals, scan, definition, reports)) return false;
            continue;
        }
        if (point.same(openLoop)) {
            const node = scan.control.statement();
            const depth = rowCount(scan.loops);
            if (depth === 0 || rowAt(scan.loops, depth - 1).node.position !== node.position) {
                appendRow(scan.loops, new Repetition(node, scan.exits, builder.editScopes().openStream()));
            }
            let loop = editLast(scan.loops);
            if (!loop.start(syntax, bindings, headers, id, scan.control, builder, locals, cursor, reports)) return false;
            scan.exits = loop.exits;
            continue;
        }
        if (point.same(backEdge)) {
            const outcome = editLast(scan.loops).finish(syntax, bindings, headers, id, scan.control, builder, locals, cursor, reports);
            if (outcome === null) return false;
            scan.exits = rowAt(scan.loops, rowCount(scan.loops) - 1).previous;
            if (!outcome.repeat() && !popRow(scan.loops).valid) scan.reject();
            continue;
        }
        if (point.same(enterBlock)) {
            scan.control.enter(syntax, builder.activeScopes().terminalCount(scan.exits));
            continue;
        }
        if (point.same(leaveBlock)) {
            const closed = scan.control.leave();
            if (builder.preparation.trial()) continue;
            const depth = locals.handlers.count();
            const boundary = closed.node.position === block.position ? definition
                : depth === 0 ? closed.node : locals.handlers.at(depth - 1).boundary(syntax, closed.node);
            if (scan.control.live() && locals.resources !== null
                && !locals.resources.check(syntax, headers.types(), locals.writes, boundary, closed.node, reports,
                    builder.failures, false, locals.exits, null)) scan.reject();
            const cleanup = locals.resources === null ? null : locals.resources.leave(boundary);
            let guard = locals.writes.lastGuard();
            while (guard !== null && guard.position > closed.node.position) {
                locals.writes.releaseGuard(guard);
                guard = locals.writes.lastGuard();
            }
            if (scan.control.live() && !locals.writes.journal.leaveScope(syntax, closed.node.position === block.position ? definition : closed.node, reports)) {
                if (reports.stopped()) return false;
                scan.reject();
            }
            builder.editScopes().store(bindings.scopeOf(closed.node), closed.node, closed.first, scan.exits, scan.control.live(), move(cleanup));
            continue;
        }
        if (point.same(alternateBranch)) {
            let split = editLast(scan.branches);
            if (!locals.writes.journal.alternate(split, scan.control.live(), syntax.span(scan.control.selection()), reports)) return false;
            const action = builder.action(scan.control.selection());
            if (action !== null && action.kind.same(actBranch) && !applyEdge(locals.writes, headers.types(), builder.output.ops.branch.get(action).refinement, false,
                syntax.span(scan.control.selection()), reports)) return false;
            scan.control.alternate(syntax);
            continue;
        }
        if (point.same(joinBranch)) {
            let branch = popRow(scan.branches);
            if (!locals.writes.journal.join(branch, scan.control.thenContinues(), scan.control.live(), headers.editTypes(), syntax.span(scan.control.selection()), reports)) return false;
            scan.control.join();
            continue;
        }
        if (!point.same(nextSource)) throw new Error("Unexpected control point");
        const statement = scan.control.statement();
        const form = legacyKind(syntax, statement);
        const edge = jumpExit(form);
        if (edge !== null) {
            const depth = rowCount(scan.loops);
            if (depth === 0) {
                if (!reports.report(Finding.plain(issueLOOP01, syntax.span(statement), null))) return false;
                scan.reject();
            } else {
                const current = rowAt(scan.loops, depth - 1);
                const jumpAction = builder.output.ops.addJump(edge, headers.editTypes().primitive(kindVoid), current.node);
                builder.decide(statement, jumpAction);
                if (scan.control.live()) {
                    const jump = new Completion(edge, statement, null);
                    builder.editScopes().record(scan.exits, jump);
                    if (!dispatch(syntax, bindings, headers, builder, locals, scan, definition, jump, reports)) return false;
                }
            }
            scan.control.advance(syntax, true, null, false);
            continue;
        }
        if (!cursor.paused()) locals.writes.enter(scan.control.live());
        const completion = checkStatement(syntax, bindings, headers, id, builder, statement, locals, cursor, reports);
        if (cursor.paused() || reports.stopped() || builder.preparation.pending()) return false;
        const accepted = completion !== null;
        const terminator = completion ?? (form.same(formReturn) ? exitReturn : exitNormal);
        const terminal = !terminator.same(exitNormal);
        if (scan.control.live() && terminal) {
            const exit = new Completion(terminator, statement, cursor.returned);
            if (accepted && !terminator.same(exitNoReturn) && !dispatch(syntax, bindings, headers, builder, locals, scan, definition, exit, reports)) return false;
            builder.editScopes().record(scan.exits, exit);
        }
        if (!accepted) scan.reject();
        if (form.same(formIf)) {
            const action = builder.action(statement);
            const outcome = action !== null && action.kind.same(actBranch) ? builder.output.ops.branch.get(action).outcome : eitherArm;
            appendRow(scan.branches, locals.writes.journal.split(statement));
            if (action !== null && action.kind.same(actBranch) && !applyEdge(locals.writes, headers.types(), builder.output.ops.branch.get(action).refinement, true,
                syntax.span(statement), reports)) return false;
            scan.control.advance(syntax, terminal, outcome, locals.pendingTruth());
        } else scan.control.advance(syntax, terminal, null, false);
    }
    if (scan.control.live()) {
        if (!locals.writes.complete(syntax, bindings, block, reports)) scan.reject();
        if (reports.stopped()) return false;
    }
    if (scan.control.provesFallthrough() && !resultKind.same(kindVoid)) {
        const annotation = locals.arrow !== null ? legacyArrowResult(syntax, locals.arrow.site) ?? locals.arrow.site
            : legacyKind(syntax, definition).same(formConstructor) ? definition : headers.annotation(syntax, id);
        const bodySpan = syntax.span(block);
        const end = bodySpan.end();
        if (!reports.report(Finding.difference(issueBODY01, new Span(bodySpan.key(), end - 1, end),
            syntax.span(annotation), typeName(resultKind), "Fallthrough"))) return false;
        scan.reject();
    }
    return scan.valid;
}
