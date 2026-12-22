import { legacyCatchBody, legacyFinallyBody, legacyKind, legacyLoopInitializer, legacyLoopStep,
    legacyTryBody, formFor, formIf, formReturn, formThrow } from "../syntax/legacy.js";
import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import type { ReleaseKind, ExitKind } from "../platform/vocabulary.js";
export type { ReleaseKind, ExitKind } from "../platform/vocabulary.js";
import { actBranch, actTry } from "../check/action-kinds.js";
import { type ContextId, type InstanceId } from "../base/ids.js";
import { sameDeclarationId, type ScopeId } from "../names/declaration.js";
import { type NodeId } from "../syntax/node.js";
import { issueCredential } from "../platform/identity.js";
import type { Bindings } from "../names/scopes.js";
import type { Bodies } from "../check/body-data.js";
import type { CheckedScopes, Completion, ScopeTableId } from "../check/scope-exits.js";
import { alternateBranch, backEdge, Control, endBody, enterBlock, handleSection, joinBranch, leaveBlock, nextSource,
    openLoop, startTry, type ExitReason, jumpExit, exitThrow, exitClose, exitBreak, exitContinue, exitNormal,
    exitReturn, exitNoReturn } from "../check/control.js";
import type { ReleaseSlot } from "../check/release-profile.js";
import { jumpKind } from "../check/flow-actions.js";
import { Error, type borrow, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../base/stack.js";
import type { Syntax } from "../syntax/tree.js";
import type { ProgramData } from "./data.js";
import type { ContextRef, NodeRef, ScopeRef } from "./references.js";

export function releaseName(slot: ReleaseSlot): ReleaseKind {
    if (slot.duty.automatic()) return "Release";
    if (slot.duty.guard()) return "GuardRelease";
    if (slot.duty.completion()) return "MustFinish";
    throw new Error("Unknown cleanup duty");
}

class LoopRange {
    readonly outer: uint32;
    readonly first: uint32;
    breaks: uint32;

    constructor(outer: uint32, first: uint32) {
        this.breaks = 0;
        this.outer = outer;
        this.first = first;
    }
}

class ProtectedRange {
    readonly outer: ScopeId;
    readonly next: uint32;
    readonly stream: uint32;
    readonly loops: uint32;
    pending: List<Completion>;
    normal: boolean;

    constructor(outer: ScopeId, next: uint32, stream: uint32, loops: uint32) {
        this.pending = createList<Completion>();
        this.normal = false;
        this.outer = outer;
        this.next = next;
        this.stream = stream;
        this.loops = loops;
    }
}

function interceptsJump(regions: List<ProtectedRange>, loopDepth: uint32): boolean {
    const depth = rowCount(regions);
    return depth !== 0 && rowAt(regions, depth - 1).loops === loopDepth;
}

export function checkExits(syntax: Syntax, bindings: Bindings, bodies: Bodies, ranges: CheckedScopes, initial: ScopeId): uint32 {
    const entry = ranges.exits(initial);
    let active = initial;
    let control = new Control(syntax, entry.block);
    let count: uint32 = 0;
    let next: uint32 = 0;
    let stream: uint32 = 0;
    let loops = createList<LoopRange>();
    let protectedRanges = createList<ProtectedRange>();
    while (true) {
        const point = control.point(syntax);
        if (point.same(endBody)) break;
        const root = ranges.exits(active);
        if (point.same(startTry)) {
            const statement = control.statement();
            appendRow(protectedRanges, new ProtectedRange(active, next, stream, rowCount(loops)));
            active = bindings.scopeOf(legacyTryBody(syntax, statement));
            next = 0;
            stream = 0;
            control.protect(syntax);
            continue;
        }
        if (point.same(handleSection)) {
            const frame = control.handler();
            const action = bodies.actionAt(frame.node);
            if (rowCount(protectedRanges) === 0) throw new Error("Missing protected range");
            let region = editLast(protectedRanges);
            if (action === null || !action.kind.same(actTry) || frame.body.position !== root.block.position
                || next !== root.after - root.first || region.loops !== rowCount(loops)) throw new Error("Invalid protected range");
            const caught = legacyCatchBody(syntax, frame.node);
            const finalizer = legacyFinallyBody(syntax, frame.node);
            const first = frame.body.position === legacyTryBody(syntax, frame.node).position;
            const last = finalizer !== null && frame.body.position === finalizer.position;
            if (!last && control.live()) region.normal = true;
            for (let position: uint32 = 0; position < next; position += 1) {
                const exit = ranges.exit(root, position);
                if (first && caught !== null && exit.kind.same(exitThrow)) continue;
                appendRow(region.pending, exit);
            }
            const following = first && caught !== null ? caught : last ? null : finalizer;
            if (following !== null) {
                active = bindings.scopeOf(following);
                control.section(syntax, following, first && caught !== null ? bodies.ops.protection.get(action).catches : bodies.ops.protection.get(action).finalizes);
                next = 0;
                continue;
            }
            const resumes = !last || control.live();
            if (bodies.ops.protection.get(action).resumes !== resumes || bodies.ops.protection.get(action).continues !== (resumes && region.normal)) throw new Error("Crossed handler continuation");
            const completed = popRow(protectedRanges);
            const protectedJump = interceptsJump(protectedRanges, rowCount(loops));
            next = completed.next;
            active = completed.outer;
            const outer = ranges.exits(active);
            stream = completed.stream;
            for (let index: uint32 = 0; index < rowCount(completed.pending); index += 1) {
                const exit = rowAt(completed.pending, index);
                if (!resumes && finalizer !== null && !exit.kind.same(exitNoReturn) && exit.source.position < finalizer.position) continue;
                stream += 1;
                if (exit.kind.jumps() && !protectedJump) {
                    control.resumeJump(exit.kind);
                    if (exit.kind.same(exitBreak)) editLast(loops).breaks += 1;
                    continue;
                }
                const observed = ranges.exit(outer, next);
                if (exit.source.position !== observed.source.position || !exit.kind.same(observed.kind)) throw new Error("Crossed handler exit");
                next += 1;
            }
            control.section(syntax, null, bodies.ops.protection.get(action).continues);
            continue;
        }
        if (point.same(openLoop)) {
            const node = control.statement();
            if (legacyKind(syntax, node).same(formFor)) {
                const scope = bindings.scopeOf(node);
                if (bindings.blockNode(scope).position !== node.position
                    || !sameDeclarationId(bindings.scopeOwner(scope), ranges.declaration)) throw new Error("Wrong loop binding");
                count += 1;
            }
            appendRow(loops, new LoopRange(stream, next));
            stream = 0;
            const initial = legacyLoopInitializer(syntax, node);
            const stop = initial !== null && next < root.exitCount() && ranges.exit(root, next).source.position === initial.position;
            if (stop) {
                if (!control.live() || !ranges.exit(root, next).kind.same(exitNoReturn)) throw new Error("Invalid initializer exit");
                stream += 1;
                next += 1;
            }
            const action = bodies.actionAt(node);
            if (action === null || !action.kind.same(actBranch)) throw new Error("Unclosed loop");
            if (!stop && control.live() && bodies.ops.branch.get(action).outcome.neither()) {
                const exit = ranges.exit(root, next);
                if (!exit.kind.same(exitNoReturn) || exit.source.position !== node.position) throw new Error("Invalid test exit");
                stream += 1;
                next += 1;
            }
            control.open(syntax, stop, bodies.ops.branch.get(action).outcome, false);
            continue;
        }
        if (point.same(backEdge)) {
            const node = control.loop();
            if (node === null) throw new Error("Missing loop");
            const range = popRow(loops);
            const step = legacyLoopStep(syntax, node);
            if (step !== null && next < root.exitCount() && ranges.exit(root, next).source.position === step.position) {
                if (!control.stepLive() || !ranges.exit(root, next).kind.same(exitNoReturn)) throw new Error("Invalid loop update exit");
                next += 1;
            }
            const terminals = next - range.first;
            if (legacyKind(syntax, node).same(formFor)) {
                const scope = ranges.exits(bindings.scopeOf(node));
                if (scope.block.position !== node.position || scope.first !== 0
                    || scope.after !== terminals + range.breaks || scope.normal !== control.skips()) throw new Error("Crossed loop exits");
            }
            stream = range.outer + terminals;
            control.close(false);
            continue;
        }
        if (point.same(enterBlock)) {
            const node = control.statement();
            const scope = bindings.scopeOf(node);
            if (bindings.blockNode(scope).position !== node.position
                || !sameDeclarationId(bindings.scopeOwner(scope), ranges.declaration)) throw new Error("Wrong block binding");
            count += 1;
            control.enter(syntax, stream);
            continue;
        }
        if (point.same(leaveBlock)) {
            const closed = control.leave();
            const exits = ranges.exits(bindings.scopeOf(closed.node));
            if (exits.block.position !== closed.node.position
                || exits.first !== closed.first || exits.after !== stream || exits.normal !== control.live()) {
                throw new Error("Crossed scope exits");
            }
            continue;
        }
        if (point.same(alternateBranch)) {
            control.alternate(syntax);
            continue;
        }
        if (point.same(joinBranch)) {
            control.join();
            continue;
        }
        if (!point.same(nextSource)) throw new Error("Unexpected control point");
        const statement = control.statement();
        const kind = legacyKind(syntax, statement);
        const edge = jumpExit(kind);
        if (edge !== null) {
            const action = bodies.actionAt(statement);
            if (action === null || !action.kind.same(jumpKind(edge))) throw new Error("Unbound jump");
            const loop = control.loop();
            if (loop === null || bodies.ops.jump.get(action).target.position !== loop.position) throw new Error("Unbound jump");
            if (control.live()) {
                stream += 1;
                if (interceptsJump(protectedRanges, rowCount(loops))) {
                    const jump = ranges.exit(root, next);
                    if (jump.source.position !== statement.position || !jump.kind.same(edge)) throw new Error("Crossed protected jump");
                    next += 1;
                } else {
                    if (edge.same(exitBreak)) editLast(loops).breaks += 1;
                    control.jump(edge);
                }
            }
            control.advance(syntax, true, null, false);
            continue;
        }
        const exit = next < root.exitCount() ? ranges.exit(root, next) : null;
        let terminal = false;
        if (exit !== null && exit.source.position === statement.position) {
            terminal = true;
            if (!control.live() || exit.kind.same(exitNormal) || (exit.kind.same(exitReturn) && !kind.same(formReturn))
                || (exit.kind.same(exitThrow) && !kind.same(formThrow))) {
                throw new Error("Invalid terminal statement");
            }
            next += 1;
            stream += 1;
        } else if (control.live() && (kind.same(formReturn) || kind.same(formThrow))) throw new Error("Skipped transfer");
        const action = bodies.actionAt(statement);
        if (kind.same(formIf) && (action === null || !action.kind.same(actBranch)
            || (control.live() && bodies.ops.branch.get(action).outcome.neither() !== terminal))) throw new Error("Unclosed branch");
        control.advance(syntax, terminal, action !== null && action.kind.same(actBranch) ? bodies.ops.branch.get(action).outcome : null, false);
    }
    if (active.position !== initial.position || rowCount(protectedRanges) !== 0) throw new Error("Unclosed protected range");
    if (control.live()) {
        const exit = ranges.exit(entry, next);
        if (!exit.kind.same(exitNormal) || exit.source.position !== entry.block.position) throw new Error("Missing fallthrough");
        next += 1;
    }
    if (next !== entry.exitCount()) throw new Error("Unconsumed body exit");
    return count;
}

class CheckedExitFields {
    readonly data: borrow<ProgramData>;
    readonly block: NodeId;
    readonly scope: ScopeId;
    readonly context: ContextId;
    readonly reason: ExitReason;
    readonly source: NodeId;

    constructor(data: ProgramData, reason: owned<ExitReason>, source: owned<NodeId>, block: owned<NodeId>,
        scope: owned<ScopeId>, context: owned<ContextId>) {
        this.data = data;
        this.source = source;
        this.reason = reason;
        this.block = block;
        this.scope = scope;
        this.context = context;
    }
}

export class CheckedExit {
    private readonly slot: PrivateRecord<CheckedExitFields>;

    constructor(data: ProgramData, reason: owned<ExitReason>, source: owned<NodeId>, block: owned<NodeId>,
        scope: owned<ScopeId>, context: owned<ContextId>) {
        this.slot = storeRecord("CheckedExit", new CheckedExitFields(data, reason, source, block, scope, context));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    kind(): ExitKind {
        const view = readRecord(this, this.slot, "CheckedExit");
        if (view.reason.same(exitThrow)) return "Throw";
        if (view.reason.same(exitClose)) return "Close";
        if (view.reason.same(exitBreak)) return "Break";
        if (view.reason.same(exitContinue)) return "Continue";
        if (view.reason.same(exitNormal)) return "Normal";
        if (view.reason.same(exitReturn)) return "Return";
        if (view.reason.same(exitNoReturn)) return "NoReturn";
        throw new Error("Unknown exit");
    }
    source(): NodeRef {
        const view = readRecord(this, this.slot, "CheckedExit");
        return issueCredential(view.data.refs.node, view.source.position);
    }
    block(): NodeRef {
        const view = readRecord(this, this.slot, "CheckedExit");
        return issueCredential(view.data.refs.node, view.block.position);
    }
    scope(): ScopeRef {
        const view = readRecord(this, this.slot, "CheckedExit");
        return issueCredential(view.data.refs.scope, view.scope.position);
    }
    context(): ContextRef {
        const view = readRecord(this, this.slot, "CheckedExit");
        return issueCredential(view.data.refs.context, view.context.position);
    }
}

class ExitRangeFields {
    readonly data: borrow<ProgramData>;
    readonly inventory: ScopeTableId;
    readonly slot: uint32;
    readonly specialization: InstanceId | null;
    readonly scope: ScopeId;
    readonly context: ContextId;

    constructor(data: ProgramData, inventory: owned<ScopeTableId>, slot: owned<uint32>, scope: owned<ScopeId>,
        context: owned<ContextId>, specialization: owned<InstanceId | null>) {
        this.data = data;
        this.inventory = inventory;
        this.slot = slot;
        this.specialization = specialization;
        this.scope = scope;
        this.context = context;
    }
}

export class ExitRange {
    private readonly slot: PrivateRecord<ExitRangeFields>;

    constructor(data: ProgramData, inventory: owned<ScopeTableId>, slot: owned<uint32>, scope: owned<ScopeId>,
        context: owned<ContextId>, specialization: owned<InstanceId | null>) {
        this.slot = storeRecord("ExitRange", new ExitRangeFields(data, inventory, slot, scope, context,
            specialization));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    cleanupCount(): uint32 {
        const view = readRecord(this, this.slot, "ExitRange");
        return view.data.bodies.cleanupCount(view.inventory, view.slot, view.specialization);
    }

    cleanupSource(index: owned<uint32>): NodeRef {
        const view = readRecord(this, this.slot, "ExitRange");
        const site = view.data.bodies.cleanupSource(view.inventory, view.slot, view.specialization, index);
        return issueCredential(view.data.refs.node, site.position);
    }

    cleanupKind(index: uint32): ReleaseKind {
        const view = readRecord(this, this.slot, "ExitRange");
        const site = view.data.bodies.cleanupSource(view.inventory, view.slot, view.specialization, index);
        const slot = view.data.bodies.releaseAt(view.inventory, site, view.specialization);
        if (slot === null || !slot.role.binding()) throw new Error("Missing cleanup binding");
        return releaseName(slot);
    }

    count(): uint32 {
        const view = readRecord(this, this.slot, "ExitRange");
        return view.data.bodies.scopes(view.inventory).rangeAt(view.slot).exitCount();
    }

    at(position: owned<uint32>): CheckedExit {
        const view = readRecord(this, this.slot, "ExitRange");
        const scopes = view.data.bodies.scopes(view.inventory);
        const body = scopes.rangeAt(view.slot);
        const exit = scopes.exit(body, position);
        return new CheckedExit(view.data, exit.kind, exit.source, body.block, view.scope, view.context);
    }
}
