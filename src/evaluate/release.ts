import type { BodyBuilder } from "../check/contexts.js";
import type { DeclarationId, InstanceId, NodeId, TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { EvaluationSite } from "../model/limits.js";
import { nextMergeWidth, OrderedPositions } from "../model/order.js";
import { Error, type mut, type owned, type uint32 } from "../platform/core.js";
import { popRow, rowCount, type List } from "../platform/list.js";
import type { Syntax } from "../syntax/tree.js";
import { type Aggregate, aggregate, type Callable, type RuntimeValue } from "../types/value.js";
import type { Calls } from "./slots.js";
import { Activation } from "./execute.js";
import { type Frame, frameBytes, type Temporary } from "./frame.js";
import type { Functions } from "./functions.js";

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

export function leave(syntax: Syntax, functions: Functions | null, frame: mut<Step>,
    reports: mut<Reports>): Release | null {
    if (frame.invocation === null || frame.invocation.release === null || frame.invocation.source === null) {
        throw new Error("Missing release");
    }
    const child = release(syntax, functions, frame.invocation.release, frame.invocation.source, frame.site, liveDepth(frame), reports);
    frame.invocation.release = null;
    return child;
}

export function drain(syntax: Syntax, functions: Functions | null, rows: mut<List<Temporary> | null>, frame: Frame,
    reports: mut<Reports>): Release | null {
    if (rows === null) return null;
    while (frame.hasTemporaries(rowCount(rows))) {
        if (!reports.admitOperation(frame.site)) return null;
        const item = popRow(rows);
        if (item.value === null) continue;
        const child = release(syntax, functions, item.value, item.source, frame.site, frame.active, reports);
        if (reports.stopped() || child !== null) return child;
    }
    return null;
}

export class Release {
    readonly kind: "Release";
    readonly node: NodeId;
    readonly site: EvaluationSite;
    readonly active: uint32;
    private owner: Aggregate | Callable | null;
    private remaining: uint32;
    private readonly order: OrderedPositions | null;
    private pendingHook: DeclarationId | null;
    invocation: Activation | null;

    constructor(owner: owned<Aggregate | Callable>, node: NodeId, site: EvaluationSite, active: uint32,
        order: owned<OrderedPositions | null>, count: uint32) {
        this.kind = "Release";
        this.pendingHook = owner.kind === "Nominal" && owner.complete() && owner.fields !== null
            ? owner.fields.hook : null;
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

    descend(this: mut<Release>, syntax: Syntax, functions: mut<Functions | null>,
        reports: mut<Reports>): Release | null {
        if (this.owner === null || this.pendingHook !== null) throw new Error("Unfinished release hook");
        while (this.remaining > 0) {
            if (!reports.admitOperation(this.site)) return null;
            this.remaining -= 1;
            let value: RuntimeValue | null;
            if (this.owner.kind === "Callable") {
                if (functions === null || functions.captures === null || this.owner.environment === null) {
                    throw new Error("Missing capture owner");
                }
                value = functions.captures.withdraw(this.owner.environment, this.remaining);
            } else value = this.owner.takeForRelease(this.order === null ? this.remaining : this.order.at(this.remaining));
            if (value === null) continue;
            const child = release(syntax, functions, value, this.node, this.site, this.active, reports);
            if (reports.stopped() || child !== null) return child;
        }
        return null;
    }
}

export function release(syntax: Syntax, functions: Functions | null, input: RuntimeValue, node: NodeId,
    origin: EvaluationSite, active: uint32, reports: mut<Reports>): Release | null {
    const value = input !== true && input !== false && input !== "Absence" && input.kind === "Interface" ? input.payload : input;
    let owner: Aggregate | Callable;
    let remaining: uint32;
    const composite = aggregate(value);
    if (composite !== null) {
        remaining = composite.releaseCount();
        if (remaining === 0 && (!composite.complete() || composite.fields === null || composite.fields.hook === null)) return null;
        owner = composite;
    } else {
        if (value === true || value === false || value === "Absence" || value.kind !== "Callable"
            || value.environment === null) return null;
        if (functions === null || functions.captures === null) throw new Error("Missing capture owner");
        remaining = functions.captures.count(value.environment);
        owner = value;
    }
    const site = reports.induced(syntax.span(node), origin);
    if (!reports.admitOperation(site) || !reports.admitEvaluation(site, active, true, 48)) return null;
    let order: OrderedPositions | null = null;
    if (owner.kind === "FixedArray" && owner.fill !== null && owner.stored() > 1) {
        const count = owner.stored();
        if (!reports.admitEvaluationBytes(site, 8 * count)) return null;
        for (let width: uint32 = 1; width < count; width = nextMergeWidth(width, count)) {
            if (!reports.admitWork("constant", count, syntax.span(node))) return null;
        }
        order = new OrderedPositions(count, (first, second) => {
            const left = owner.key(first);
            const right = owner.key(second);
            return left < right ? -1 : left === right ? 0 : 1;
        });
    }
    return new Release(owner, node, site, active + 1, order, remaining);
}
