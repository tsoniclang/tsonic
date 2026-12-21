import type { BodyBuilder } from "../check/contexts.js";
import { Application } from "../check/preparation.js";
import type { InstanceId, NodeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { ChargeSite } from "../model/limits.js";
import { nextMergeWidth, OrderedPositions } from "../model/order.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { appendRow, popRow, type List } from "../platform/list.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { type Aggregate, aggregate, type RuntimeValue } from "../types/value.js";
import { Activation, type Captures } from "./execute.js";
import { at, type Frame, frameBytes } from "./frame.js";
import type { Functions } from "./functions.js";

export type Step = Frame | Release;

export function leave(syntax: Syntax, functions: Functions | null, stack: mut<List<Step>>, frame: Step,
    reports: mut<Reports>): boolean {
    const call = frame.invocation;
    if (call === null || call.release === null || call.source === null) throw new Error("Missing release");
    const child = release(syntax, functions, call.release, call.source, frame.site, frame.active + call.depth(), reports);
    call.release = null;
    if (child !== null) appendRow(stack, child);
    return !reports.stopped();
}

export function drain(syntax: Syntax, functions: Functions | null, stack: mut<List<Step>>, frame: mut<Frame>,
    reports: mut<Reports>): boolean {
    while (frame.temporaries !== null) {
        if (!reports.admitOperation(frame.site)) return false;
        const item = frame.temporaries;
        frame.temporaries = item.prior;
        if (item.value === null) continue;
        const child = release(syntax, functions, item.value, item.source, frame.site, frame.active, reports);
        if (reports.stopped()) return false;
        if (child !== null) {
            appendRow(stack, child);
            return false;
        }
    }
    return true;
}

export class Release {
    readonly kind: "Release";
    readonly node: NodeId;
    readonly site: ChargeSite;
    readonly active: uint32;
    owner: Aggregate | Captures;
    private remaining: uint32;
    private readonly order: OrderedPositions | null;
    private called: boolean;
    invocation: Activation | null;

    constructor(owner: Aggregate | Captures, node: NodeId, site: ChargeSite, active: uint32,
        order: OrderedPositions | null) {
        this.kind = "Release";
        this.called = false;
        this.invocation = null;
        this.owner = owner;
        this.node = node;
        this.site = site;
        this.active = active;
        this.remaining = owner.kind === "Captures" ? owner.plan.count() : owner.releaseCount();
        this.order = order;
    }

    next(this: mut<Release>, syntax: Syntax, builder: BodyBuilder, headers: Headers,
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
                        headers.callableType(hook), this.node, instance));
                    return null;
                }
            }
            if (!reports.admitEvaluation(this.site, this.active, true, frameBytes)) return null;
            this.invocation = new Activation();
            this.invocation.specialization = instance;
            this.invocation.installReceiver(value);
        }
        const child = this.invocation.next(syntax, builder, body.body(), this.site, this.active + 1, reports);
        if (child === null && this.invocation.release === null && !this.invocation.failed()) this.called = true;
        return child;
    }

    descend(this: mut<Release>, syntax: Syntax, stack: mut<List<Step>>, functions: Functions | null,
        reports: mut<Reports>): boolean {
        while (this.remaining > 0) {
            if (!reports.admitOperation(this.site)) return false;
            this.remaining -= 1;
            const value = this.owner.kind === "Captures" ? this.owner.take(this.remaining)
                : this.owner.takeForRelease(this.order === null ? this.remaining : this.order.at(this.remaining));
            if (value === null) continue;
            const child = release(syntax, functions, value, this.node, this.site, this.active, reports);
            if (reports.stopped()) return false;
            if (child !== null) {
                appendRow(stack, child);
                return true;
            }
        }
        popRow(stack);
        return true;
    }
}

export function release(syntax: Syntax, functions: Functions | null, input: RuntimeValue, node: NodeId,
    origin: ChargeSite, active: uint32, reports: mut<Reports>): Release | null {
    const value = input !== true && input !== false && input !== "Absence" && input.kind === "Interface" ? input.payload : input;
    let owner: Aggregate | Captures;
    if (aggregate(value)) {
        if (value.releaseCount() === 0 && (!value.complete() || value.fields === null || value.fields.hook === null)) return null;
        owner = value;
    } else {
        if (value === true || value === false || value === "Absence" || value.kind !== "Callable"
            || value.environment === null) return null;
        const environment = functions === null ? null : functions.environment(value.environment);
        if (environment === null) throw new Error("Missing capture owner");
        owner = environment;
    }
    const site = at(syntax, node, origin);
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
    return new Release(owner, node, site, active + 1, order);
}
