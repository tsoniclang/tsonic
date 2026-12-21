import type { BodyBuilder } from "../check/contexts.js";
import { Application } from "../check/preparation.js";
import type { InstanceId, NodeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { EvaluationSite } from "../model/limits.js";
import { nextMergeWidth, OrderedPositions } from "../model/order.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { popRow, rowCount, type List } from "../platform/list.js";
import type { Headers } from "../signatures/headers.js";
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
    owner: Aggregate | Callable;
    private remaining: uint32;
    private readonly order: OrderedPositions | null;
    private called: boolean;
    invocation: Activation | null;

    constructor(owner: Aggregate | Callable, node: NodeId, site: EvaluationSite, active: uint32,
        order: OrderedPositions | null, count: uint32) {
        this.kind = "Release";
        this.called = false;
        this.invocation = null;
        this.owner = owner;
        this.node = node;
        this.site = site;
        this.active = active;
        this.remaining = count;
        this.order = order;
    }

    next(this: mut<Release>, calls: mut<Calls>, syntax: Syntax, builder: mut<BodyBuilder>, headers: Headers,
        reports: mut<Reports>): NodeId | "Cycle" | "Failed" | null {
        const value = this.owner;
        if (this.called || value.kind !== "Nominal" || !value.complete()) return null;
        const hook = value.fields === null ? null : value.fields.hook;
        if (hook === null) return null;
        const body = builder.checkedBody(hook);
        if (body === null) {
            builder.preparation.need(syntax, hook, this.node, reports, null);
            return builder.preparation.pending() ? null : "Failed";
        }
        if (this.invocation === null) {
            let instance: InstanceId | null = null;
            if (syntax.isTemplate(hook.index())) {
                if (!reports.admitWork("specialization", 1, syntax.span(this.node))) return null;
                const key = headers.types().sequence(null, value.type);
                instance = key === null ? null : builder.instances.find(hook, key);
                let started = false;
                if (instance !== null) {
                    const expansion = builder.instances.request(instance);
                    if (expansion.failed()) return "Failed";
                    if (expansion.checking()) return "Cycle";
                    started = expansion.started();
                }
                if (!started) {
                    builder.preparation.requireApplication(new Application(hook, value.type, null,
                        headers.callableType(syntax, hook), this.node, instance));
                    return null;
                }
            }
            if (!reports.admitEvaluation(this.site, this.active, true, frameBytes)) return null;
            this.invocation = new Activation(calls);
            calls.edit(this.invocation.id).specialization = instance;
            calls.edit(this.invocation.id).installReceiver(value);
        }
        const child = this.invocation.next(calls, syntax, builder, body.body(), this.site, this.active + 1, reports);
        if (child === null && this.invocation.release === null && !this.invocation.failed()) {
            this.called = true;
            calls.leave(this.invocation.id);
            this.invocation = null;
        }
        return child;
    }

    descend(this: mut<Release>, syntax: Syntax, functions: mut<Functions | null>,
        reports: mut<Reports>): Release | null {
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
