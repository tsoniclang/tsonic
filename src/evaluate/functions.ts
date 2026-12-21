import type { BodyBuilder } from "../check/contexts.js";
import type { Capture } from "../check/environment.js";
import type { Action } from "../check/operations.js";
import type { Reports } from "../model/issues.js";
import type { ChargeSite } from "../model/limits.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import { aggregate, Callable } from "../types/value.js";
import { type Activation, Captures, Location } from "./execute.js";
import { decision, type Frame } from "./frame.js";

function root(syntax: Syntax, builder: BodyBuilder, capture: Capture, owner: Activation,
    site: ChargeSite, reports: mut<Reports>): Location | null {
    const path = new List<Action>();
    let node = capture.site;
    while (path.count() < capture.depth) {
        if (!reports.admitOperation(site) || !reports.admitEvaluationBytes(site, 16)) return null;
        path.append(decision(builder, node));
        node = syntax.ungroup(syntax.child(node, 0));
    }
    const outer = owner.captures;
    const inherited = outer?.plan.position(node) ?? null;
    const skip = inherited === null || outer === null ? 0 : outer.plan.at(inherited).depth;
    if (skip > capture.depth) throw new Error("Capture exceeds outer prefix");
    let place = inherited === null || outer === null ? owner.address(decision(builder, node)) : outer.address(inherited);
    while (path.count() > skip) {
        if (!reports.admitOperation(site)) return null;
        const value = place.read();
        const step = path.pop();
        if (value === null || !aggregate(value)) throw new Error("Missing capture owner");
        if (step.kind === "FieldRead" || step.kind === "FieldPlace" || step.kind === "FieldCopy") {
            if (value.fields === null) throw new Error("Missing captured field");
            place = new Location(value, value.fields.position(step.field));
        } else if ((step.kind === "IndexRead" || step.kind === "IndexCopy" || step.kind === "IndexPlace")
            && typeof step.index === "number") {
            if (step.index >= value.count) throw new Error("Unvalidated fixed index");
            if (value.fill !== null && !reports.admitEvaluationBytes(site, 32)) return null;
            place = new Location(value, step.index);
        } else throw new Error("Missing retained projection");
    }
    return place;
}

export class Functions {
    private instances: List<Captures> | null = null;

    create(this: mut<Functions>, syntax: Syntax, builder: BodyBuilder, types: Types,
        frame: Frame, reports: mut<Reports>): Callable | null {
        const action = frame.action;
        const type = frame.instance === null ? action.type : frame.instance.type(types, action.type);
        if (!reports.admitEvaluationBytes(frame.site, 16)) return null;
        if (action.kind === "FunctionValue") return new Callable(type, frame.node, null, null);
        if (action.kind !== "Closure") throw new Error("Missing closure");
        const creator = frame.instance?.ordinal ?? null;
        if (action.captures === null || action.captures.count() === 0) return new Callable(type, frame.node, creator, null);
        if (!reports.admitEvaluationBytes(frame.site, 32)) return null;
        const environment = new Captures(action.captures);
        for (let slot: uint32 = 0; slot < action.captures.count(); slot += 1) {
            if (!reports.admitOperation(frame.site) || !reports.admitEvaluationBytes(frame.site, 32)) return null;
            if (frame.environment === null) return null;
            const place = root(syntax, builder, action.captures.at(slot), frame.environment, frame.site, reports);
            if (place === null) return null;
            environment.acquire(place);
        }
        this.instances ??= new List<Captures>();
        const key = this.instances.count();
        this.instances.append(environment);
        return new Callable(type, frame.node, creator, key);
    }

    environment(position: uint32 | null): Captures | null {
        if (position === null) return null;
        if (this.instances === null) throw new Error("Missing capture storage");
        return this.instances.at(position);
    }
}

function replacement(action: Action): boolean {
    return action.kind === "ReplaceLocal" || action.kind === "ConditionalLocalWrite" || action.kind === "InitializeLocal"
        || action.kind === "ReplaceParameter" || action.kind === "ConditionalParameterWrite" || action.kind === "InitializeParameter";
}

export function captured(syntax: Syntax, stack: mut<List<Frame>>, frame: mut<Frame>, reports: mut<Reports>): boolean {
    const cells = frame.environment?.captures;
    if (cells === null || cells === undefined) return true;
    const site = replacement(frame.action) ? syntax.ungroup(syntax.child(frame.node, 0)) : frame.node;
    const slot = cells.plan.position(site);
    if (slot === null) return true;
    if (!reports.admitEvaluationBytes(frame.site, 16)) return false;
    let depth: uint32 = cells.plan.at(slot).depth;
    while (depth !== 0) {
        const parent = stack.at(stack.count() - 2);
        if (!reports.admitOperation(parent.site)) return false;
        if (parent.action.kind !== "Group") {
            if (parent.action.kind !== "IndexRead" && parent.action.kind !== "IndexCopy" && parent.action.kind !== "IndexPlace"
                && parent.action.kind !== "FieldRead" && parent.action.kind !== "FieldCopy" && parent.action.kind !== "FieldPlace") {
                throw new Error("Crossed capture prefix");
            }
            depth -= 1;
        }
        stack.pop();
        frame = parent;
    }
    if (replacement(frame.action)) frame.cell = cells.address(slot);
    else frame.captured = cells.address(slot);
    return true;
}
