import type { BodyBuilder } from "../check/contexts.js";
import type { Capture } from "../check/environment.js";
import type { Action } from "../check/operations.js";
import type { NodeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { ChargeSite } from "../model/limits.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import { aggregate, Callable, type Location } from "../types/value.js";
import { type Activation, Captures } from "./execute.js";
import { decision, type Frame } from "./frame.js";

function root(syntax: Syntax, builder: BodyBuilder, capture: Capture, owner: Activation,
    site: ChargeSite, reports: mut<Reports>): Location | null {
    let path = createList<Action>();
    let node = capture.site;
    while (rowCount(path) < capture.depth) {
        if (!reports.admitOperation(site) || !reports.admitEvaluationBytes(site, 16)) return null;
        appendRow(path, decision(builder, node));
        node = syntax.ungroup(syntax.child(node, 0));
    }
    const outer = owner.captures;
    const inherited = outer === null ? null : outer.plan.position(node);
    const skip = inherited === null || outer === null ? 0 : outer.plan.at(inherited).depth;
    if (skip > capture.depth) throw new Error("Capture exceeds outer prefix");
    let place = inherited === null || outer === null ? owner.address(decision(builder, node)) : outer.address(inherited);
    for (let rest = capture.depth - skip; rest > 0; rest -= 1) {
        if (!reports.admitOperation(site)) return null;
        const value = place.read();
        const step = rowAt(path, rest - 1);
        if (value === null || !aggregate(value)) throw new Error("Missing capture owner");
        if (step.kind === "FieldRead" || step.kind === "FieldPlace" || step.kind === "FieldCopy") {
            if (value.fields === null) throw new Error("Missing captured field");
            place = value.address(value.fields.position(step.field));
        } else if ((step.kind === "IndexRead" || step.kind === "IndexCopy" || step.kind === "IndexPlace")
            && step.index !== null) {
            if (step.index >= value.count) throw new Error("Unvalidated fixed index");
            if (value.fill !== null && !reports.admitEvaluationBytes(site, 32)) return null;
            place = value.address(step.index);
        } else throw new Error("Missing retained projection");
    }
    return place;
}

export class Functions {
    private instances: List<Captures> | null;

    constructor() {
        this.instances = null;
    }

    private create(this: mut<Functions>, syntax: Syntax, builder: BodyBuilder, types: Types,
        frame: Frame, reports: mut<Reports>): Callable | null {
        const action = frame.action;
        const type = frame.specialization === null ? action.type : builder.instances.request(frame.specialization).type(types, action.type);
        if (!reports.admitEvaluationBytes(frame.site, 16)) return null;
        if (action.kind === "FunctionValue") return new Callable(type, frame.node, null, null);
        if (action.kind !== "Closure") throw new Error("Missing closure");
        const creator = frame.specialization;
        if (action.captures === null || action.captures.count() === 0) return new Callable(type, frame.node, creator, null);
        if (!reports.admitEvaluationBytes(frame.site, 32)) return null;
        const environment = new Captures(action.captures);
        const owner = frame.environment;
        for (let slot: uint32 = 0; owner !== null && slot < action.captures.count(); slot += 1) {
            if (!reports.admitOperation(frame.site) || !reports.admitEvaluationBytes(frame.site, 32)) return null;
            const place = root(syntax, builder, action.captures.at(slot), owner, frame.site, reports);
            if (place === null) return null;
            environment.acquire(place);
        }
        if (this.instances === null) this.instances = createList<Captures>();
        const key = rowCount(this.instances);
        appendRow(this.instances, environment);
        return new Callable(type, frame.node, creator, key);
    }

    next(this: mut<Functions>, syntax: Syntax, builder: BodyBuilder, types: Types,
        frame: mut<Frame>, reports: mut<Reports>): NodeId | "Invalid" | null {
        if (frame.callable === null) {
            frame.callable = this.create(syntax, builder, types, frame, reports);
            if (frame.callable === null) return "Invalid";
        }
        if (frame.environment !== null) return null;
        const captures = this.environment(frame.callable.environment);
        if (captures === null) return null;
        if (frame.next !== 0) {
            const input = frame.last;
            if (input === null || input === "Fault" || input === "Dynamic") throw new Error("Missing static capture");
            captures.acquire(input);
        }
        if (frame.next === captures.plan.count()) return null;
        if (!reports.admitOperation(frame.site) || !reports.admitEvaluationBytes(frame.site, 32)) return "Invalid";
        const capture = captures.plan.at(frame.next);
        if (capture.grant !== "Read" || capture.depth !== 0) return "Invalid";
        const use = decision(builder, capture.site);
        if (use.kind !== "LocalRead" && use.kind !== "LocalCopy") return "Invalid";
        return capture.site;
    }

    environment(position: uint32 | null): Captures | null {
        if (position === null) return null;
        if (this.instances === null) throw new Error("Missing capture storage");
        return rowAt(this.instances, position);
    }
}
