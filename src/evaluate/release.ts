import type { BodyBuilder } from "../check/contexts.js";
import type { DeclarationId, InstanceId, NodeId, TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { EvaluationSite } from "../model/limits.js";
import { nextMergeWidth, OrderedPositions } from "../model/order.js";
import { Error, type mut, type owned, type uint32 } from "../platform/core.js";
import { popRow, rowCount, type List } from "../platform/list.js";
import type { Syntax } from "../syntax/tree.js";
import { type AggregateId, aggregate, type Callable, type RuntimeValue } from "../types/value.js";
import type { Calls } from "./slots.js";
import { Activation } from "./execute.js";
import { type Frame, frameBytes, type Temporary } from "./frame.js";

export type Step = Frame | Release;

export function popStep(stack: mut<List<Step>>, calls: mut<Calls>): Step {
    const step = popRow(stack);
    if (step.invocation !== null) calls.leave(step.invocation.id);
    return step;
}

export function liveDepth(frame: Step): uint32 {
    const call = frame.invocation;
    if (call === null) return frame.active;
    // Source calls use their expression frame. A hook enters a separate activation.
    return frame.active + (frame.kind === "Release" ? 1 : 0) + call.depth();
}

export function leave(syntax: Syntax, calls: Calls, frame: mut<Step>,
    reports: mut<Reports>): Release | null {
    if (frame.invocation === null || frame.invocation.release === null || frame.invocation.source === null) {
        throw new Error("Missing release");
    }
    const child = release(syntax, calls, frame.invocation.release, frame.invocation.source, frame.site, liveDepth(frame), reports);
    frame.invocation.release = null;
    return child;
}

export function drain(syntax: Syntax, calls: Calls, rows: mut<List<Temporary> | null>, frame: Frame,
    reports: mut<Reports>): Release | null {
    if (rows === null) return null;
    while (frame.hasTemporaries(rowCount(rows))) {
        if (!reports.admitOperation(frame.site)) return null;
        const item = popRow(rows);
        if (item.value === null) continue;
        const child = release(syntax, calls, item.value, item.source, frame.site, frame.active, reports);
        if (reports.stopped() || child !== null) return child;
    }
    return null;
}

export class Release {
    readonly kind: "Release";
    readonly node: NodeId;
    readonly site: EvaluationSite;
    readonly active: uint32;
    private owner: AggregateId | Callable | null;
    private remaining: uint32;
    private readonly order: OrderedPositions | null;
    private pendingHook: DeclarationId | null;
    invocation: Activation | null;

    constructor(owner: owned<AggregateId | Callable>, node: NodeId, site: EvaluationSite, active: uint32,
        order: owned<OrderedPositions | null>, count: uint32, hook: DeclarationId | null) {
        this.kind = "Release";
        this.pendingHook = hook;
        this.invocation = null;
        this.owner = owner;
        this.node = node;
        this.site = site;
        this.active = active;
        this.remaining = count;
        this.order = order;
    }

    hook(): DeclarationId | null { return this.pendingHook; }

    receiverType(): TypeId {
        if (this.pendingHook === null || this.owner === null) throw new Error("Missing release receiver");
        return this.owner.type;
    }

    enter(this: mut<Release>, calls: mut<Calls>, instance: InstanceId | null, reports: mut<Reports>): boolean {
        if (this.pendingHook === null || this.invocation !== null || this.owner === null || this.owner.kind !== "Nominal") {
            throw new Error("Invalid release invocation");
        }
        if (!reports.admitEvaluation(this.site, this.active, true, frameBytes)) return false;
        this.invocation = new Activation(calls);
        let storage = calls.edit(this.invocation.id);
        storage.specialization = instance;
        storage.installReceiver(this.owner);
        this.owner = null;
        return true;
    }

    next(this: mut<Release>, calls: mut<Calls>, syntax: Syntax, builder: BodyBuilder, body: NodeId,
        reports: mut<Reports>): NodeId | null {
        if (this.invocation === null) throw new Error("Inactive release hook");
        const child = this.invocation.next(calls, syntax, builder, body, this.site, this.active + 1, reports);
        if (child === null && this.invocation.release === null && !this.invocation.failed()) {
            this.owner = calls.edit(this.invocation.id).takeReceiver();
            this.pendingHook = null;
            calls.leave(this.invocation.id);
            this.invocation = null;
        }
        return child;
    }

    descend(this: mut<Release>, syntax: Syntax, calls: mut<Calls>,
        reports: mut<Reports>): Release | null {
        if (this.owner === null || this.pendingHook !== null) throw new Error("Unfinished release hook");
        while (this.remaining > 0) {
            if (!reports.admitOperation(this.site)) return null;
            this.remaining -= 1;
            let value: RuntimeValue | null;
            if (this.owner.kind === "Callable") {
                if (calls.captures === null || this.owner.environment === null) {
                    throw new Error("Missing capture owner");
                }
                value = calls.captures.withdraw(this.owner.environment, this.remaining);
            } else value = calls.products.edit(this.owner).takeForRelease(this.order === null ? this.remaining : this.order.at(this.remaining));
            if (value === null) continue;
            const child = release(syntax, calls, value, this.node, this.site, this.active, reports);
            if (reports.stopped() || child !== null) return child;
        }
        return null;
    }
}

export function release(syntax: Syntax, calls: Calls, input: RuntimeValue, node: NodeId,
    origin: EvaluationSite, active: uint32, reports: mut<Reports>): Release | null {
    const value = input !== true && input !== false && input !== "Absence" && input.kind === "Interface" ? input.payload : input;
    let owner: AggregateId | Callable;
    let remaining: uint32;
    let hook: DeclarationId | null = null;
    const id = aggregate(value);
    if (id !== null) {
        if (id.published) return null;
        const composite = calls.products.at(id);
        remaining = composite.releaseCount();
        if (composite.complete() && composite.fields !== null) hook = composite.fields.hook;
        if (remaining === 0 && hook === null) return null;
        owner = id;
    } else {
        if (value === true || value === false || value === "Absence" || value.kind !== "Callable"
            || value.environment === null) return null;
        if (calls.captures === null) throw new Error("Missing capture owner");
        remaining = calls.captures.count(value.environment);
        owner = value;
    }
    const site = reports.induced(syntax.span(node), origin);
    if (!reports.admitOperation(site) || !reports.admitEvaluation(site, active, true, 48)) return null;
    let order: OrderedPositions | null = null;
    const array = owner.kind === "FixedArray" ? calls.products.at(owner) : null;
    if (array !== null && array.fill !== null && array.stored() > 1) {
        const count = array.stored();
        if (!reports.admitEvaluationBytes(site, 8 * count)) return null;
        for (let width: uint32 = 1; width < count; width = nextMergeWidth(width, count)) {
            if (!reports.admitWork("constant", count, syntax.span(node))) return null;
        }
        order = new OrderedPositions(count, (first, second) => {
            const left = array.key(first);
            const right = array.key(second);
            return left < right ? -1 : left === right ? 0 : 1;
        });
    }
    return new Release(owner, node, site, active + 1, order, remaining, hook);
}
