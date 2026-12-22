import { chargeConstant } from "../diagnostics/dimensions.js";
import { actConstantRead } from "../check/action-kinds.js";
import type { BodyBuilder } from "../check/contexts.js";
import { projectLeft, projectRight, variantLeft, variantRight, type Variant } from "../platform/choice.js";
import { type CaptureId, type InstanceId } from "../base/ids.js";
import { type TypeId } from "../types/type-rows.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId } from "../syntax/node.js";
import type { Reports } from "../diagnostics/reports.js";
import type { EvaluationSite } from "../diagnostics/trail.js";
import { nextMergeWidth, OrderedPositions } from "../base/order.js";
import { move, Error, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { editLast } from "../base/stack.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { Span } from "../source/span.js";
import type { Syntax } from "../syntax/tree.js";
import { aggregate, callable, composite, direct, type AggregateId, type LanguageError, type RuntimeValue, view } from "../types/value.js";
import type { Calls } from "./slots.js";
import { Activation } from "./execute.js";
import type { Frame } from "./frame.js";
import { frameBytes, type Temporary } from "./operands.js";

export class Steps {
    private expressions: List<Frame>;
    private releases: List<Release> | null;

    constructor() {
        this.expressions = createList<Frame>();
        this.releases = null;
    }

    count(): uint32 {
        const count: uint32 = this.releases === null ? 0 : rowCount(this.releases);
        return rowCount(this.expressions) + count;
    }

    root(): NodeId { return rowAt(this.expressions, 0).node; }

    private cleanupAt(count: uint32): boolean {
        if (this.releases === null || rowCount(this.releases) === 0) return false;
        return rowAt(this.releases, rowCount(this.releases) - 1).above === count;
    }

    releasing(): boolean { return this.cleanupAt(rowCount(this.expressions)); }

    push(this: mut<Steps>, frame: owned<Frame>): void { appendRow(this.expressions, move(frame)); }

    schedule(this: mut<Steps>, task: owned<Release>): void {
        if (this.releases === null) this.releases = createList<Release>();
        task.above = rowCount(this.expressions);
        appendRow(this.releases, move(task));
    }

    current(): borrow<Frame> {
        if (this.releasing()) throw new Error("Expected expression");
        return rowAt(this.expressions, rowCount(this.expressions) - 1);
    }

    parent(): borrow<Frame> {
        const count = rowCount(this.expressions);
        if (count < 2 || this.releasing() || this.cleanupAt(count - 1)) throw new Error("Expected parent expression");
        return rowAt(this.expressions, count - 2);
    }

    readsConstant(): boolean {
        const count = rowCount(this.expressions);
        return count >= 2 && !this.cleanupAt(count - 1) && this.parent().role.same(actConstantRead);
    }

    edit(this: mut<Steps>): mut<Frame> {
        if (this.releasing()) throw new Error("Expected active expression");
        return editLast(this.expressions);
    }

    cleanup(this: mut<Steps>): mut<Release> {
        if (this.releases === null || !this.releasing()) throw new Error("Expected active cleanup");
        return editLast(this.releases);
    }

    currentCleanup(): borrow<Release> {
        if (this.releases === null || !this.releasing()) throw new Error("Expected active cleanup");
        return rowAt(this.releases, rowCount(this.releases) - 1);
    }

    depth(): uint32 {
        return this.releasing() ? this.currentCleanup().depth() : liveDepth(this.current());
    }

    throwSite(): NodeId | null {
        const call: borrow<Activation | null> = this.releasing() ? this.currentCleanup().invocation : this.current().invocation;
        return call === null ? null : call.throwSite();
    }

    raise(this: mut<Steps>, error: owned<LanguageError>): void {
        let call: mut<Activation | null> = this.releasing() ? this.cleanup().invocation : this.edit().invocation;
        if (call === null) throw new Error("Missing handler activation");
        call.raise(error);
    }

    pop(this: mut<Steps>, calls: mut<Calls>): Frame {
        if (this.releasing()) throw new Error("Expression below active cleanup");
        const frame = popRow(this.expressions);
        if (frame.invocation !== null) calls.leave(frame.invocation.id);
        return move(frame);
    }

    finishCleanup(this: mut<Steps>, calls: mut<Calls>): void {
        if (this.releases === null || !this.releasing()) throw new Error("Missing cleanup");
        const task = popRow(this.releases);
        if (task.invocation !== null) calls.leave(task.invocation.id);
    }

    collect(syntax: Syntax, site: NodeId, trail: mut<List<Span>>, splitFirst: boolean): Span | null {
        let first: Span | null = null;
        let release: uint32 = 0;
        const count = rowCount(this.expressions);
        for (let index: uint32 = 0; index < count; index += 1) {
            const frame = rowAt(this.expressions, index);
            if (frame.node.position !== site.position && (frame.role.same(actConstantRead) || frame.invocation !== null)) {
                if (splitFirst && first === null) first = syntax.span(frame.node);
                else appendRow(trail, syntax.span(frame.node));
            }
            while (this.releases !== null && release < rowCount(this.releases)) {
                const task = rowAt(this.releases, release);
                if (task.above !== index + 1) break;
                release += 1;
                if (task.node.position === site.position) continue;
                if (splitFirst && first === null) first = syntax.span(task.node);
                else appendRow(trail, syntax.span(task.node));
            }
        }
        if (this.releases !== null && release !== rowCount(this.releases)) throw new Error("Unmatched cleanup position");
        return first;
    }
}

export function liveDepth(frame: Frame): uint32 {
    return frame.invocation === null ? frame.active : frame.active + frame.invocation.depth();
}

export function leave(syntax: Syntax, calls: Calls, origin: EvaluationSite, active: uint32, call: mut<Activation>,
    reports: mut<Reports>): Release | null {
    if (call.release === null || call.source === null) throw new Error("Missing release");
    const child = release(syntax, calls, call.release, call.source, origin, active, reports);
    call.release = null;
    return move(child);
}

export function drain(syntax: Syntax, calls: Calls, rows: mut<List<Temporary> | null>, frame: Frame,
    reports: mut<Reports>): Release | null {
    if (rows === null) return null;
    while (frame.hasTemporaries(rowCount(rows))) {
        if (!reports.admitOperation(frame.site)) return null;
        const item = popRow(rows);
        if (item.value === null) continue;
        const child = release(syntax, calls, item.value, item.source, frame.site, frame.active, reports);
        if (reports.stopped() || child !== null) return move(child);
    }
    return null;
}

type ReleaseOwner = Variant<AggregateId, CaptureId>;

export class Release {
    above: uint32;
    readonly node: NodeId;
    readonly site: EvaluationSite;
    readonly active: uint32;
    private owner: ReleaseOwner | null;
    private remaining: uint32;
    private readonly order: OrderedPositions | null;
    private pendingHook: DeclarationId | null;
    invocation: Activation | null;

    constructor(owner: owned<ReleaseOwner>, node: NodeId, site: EvaluationSite, active: uint32,
        order: owned<OrderedPositions | null>, count: uint32, hook: DeclarationId | null) {
        this.above = 0;
        this.pendingHook = hook;
        this.invocation = null;
        this.owner = owner;
        this.node = node;
        this.site = site;
        this.active = active;
        this.remaining = count;
        this.order = move(order);
    }

    depth(): uint32 {
        return this.invocation === null ? this.active : this.active + 1 + this.invocation.depth();
    }

    hook(): DeclarationId | null { return this.pendingHook; }

    receiverType(): TypeId {
        if (this.pendingHook === null || this.owner === null) throw new Error("Missing release receiver");
        const receiver = projectLeft(this.owner);
        if (receiver === null || receiver.array) throw new Error("Invalid release receiver");
        return receiver.type;
    }

    enter(this: mut<Release>, calls: mut<Calls>, instance: InstanceId | null, reports: mut<Reports>): boolean {
        const receiver = this.owner === null ? null : projectLeft(this.owner);
        if (this.pendingHook === null || this.invocation !== null || receiver === null || receiver.array) {
            throw new Error("Invalid release invocation");
        }
        if (!reports.admitEvaluation(this.site, this.active, frameBytes)) return false;
        this.invocation = new Activation(calls);
        let storage = calls.edit(this.invocation.id);
        storage.specialization = instance;
        storage.installReceiver(direct(composite(receiver)));
        this.owner = null;
        return true;
    }

    next(this: mut<Release>, calls: mut<Calls>, syntax: Syntax, builder: BodyBuilder, body: NodeId,
        reports: mut<Reports>): NodeId | null {
        if (this.invocation === null) throw new Error("Inactive release hook");
        const child = this.invocation.next(calls, syntax, builder, body, this.site, this.active + 1, reports);
        if (child === null && this.invocation.release === null && !this.invocation.failed()) {
            this.owner = variantLeft<AggregateId, CaptureId>(calls.edit(this.invocation.id).takeReceiver());
            this.pendingHook = null;
            calls.leave(this.invocation.id);
            this.invocation = null;
        }
        return child;
    }

    descend(this: mut<Release>, syntax: Syntax, calls: mut<Calls>,
        reports: mut<Reports>): Release | null {
        if (this.owner === null || this.pendingHook !== null) throw new Error("Unfinished release hook");
        const id = projectLeft(this.owner);
        const capture = projectRight(this.owner);
        while (this.remaining > 0) {
            if (!reports.admitOperation(this.site)) return null;
            this.remaining -= 1;
            let value: RuntimeValue | null;
            if (id === null) {
                if (calls.captures === null || capture === null) {
                    throw new Error("Missing capture owner");
                }
                value = calls.captures.withdraw(capture, this.remaining);
            } else value = calls.products.edit(id).takeForRelease(this.order === null ? this.remaining : this.order.at(this.remaining));
            if (value === null) continue;
            const child = release(syntax, calls, value, this.node, this.site, this.active, reports);
            if (reports.stopped() || child !== null) return move(child);
        }
        return null;
    }
}

export function release(syntax: Syntax, calls: Calls, input: RuntimeValue, node: NodeId,
    origin: EvaluationSite, active: uint32, reports: mut<Reports>): Release | null {
    const contract = view(input);
    let owner: ReleaseOwner;
    let remaining: uint32;
    let hook: DeclarationId | null = null;
    const id = contract === null ? aggregate(input) : contract.payload;
    if (id !== null) {
        if (id.published) return null;
        const composite = calls.products.at(id);
        remaining = composite.releaseCount();
        if (composite.complete() && composite.fields !== null) hook = composite.fields.hook;
        if (remaining === 0 && hook === null) return null;
        owner = variantLeft<AggregateId, CaptureId>(id);
    } else {
        const value = callable(input);
        if (value === null || value.environment === null) return null;
        if (calls.captures === null) throw new Error("Missing capture owner");
        remaining = calls.captures.count(value.environment);
        owner = variantRight<AggregateId, CaptureId>(value.environment);
    }
    const site = reports.induced(syntax.span(node), origin);
    if (!reports.admitOperation(site) || !reports.admitEvaluation(site, active, 48)) return null;
    let order: OrderedPositions | null = null;
    if (id !== null && id.array) {
        const array = calls.products.at(id);
        if (array.fill !== null && array.stored() > 1) {
            const count = array.stored();
            if (!reports.admitEvaluationBytes(site, 8 * count)) return null;
            for (let width: uint32 = 1; width < count; width = nextMergeWidth(width, count)) {
                if (!reports.admitWork(chargeConstant, count, syntax.span(node))) return null;
            }
            order = new OrderedPositions(count, (first, second) => {
                const left = array.key(first);
                const right = array.key(second);
                return left < right ? -1 : left === right ? 0 : 1;
            });
        }
    }
    return new Release(owner, node, site, active + 1, move(order), remaining, hook);
}
