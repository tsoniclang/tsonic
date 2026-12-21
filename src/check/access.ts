import type { Place } from "./places.js";
import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { supportsCopy } from "../types/relations.js";
import { writable } from "./members.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization } from "./initialization.js";
import { type Action, type FieldSelection, type IndexSelection, selectedSignature } from "./operations.js";

type Access = "Evaluate" | "Read" | "Mut" | "Owned" | "Move" | "Address";

class Projection {
    readonly step: FieldSelection | IndexSelection;
    readonly outer: Projection | null;
    readonly guards: Delivery | null;

    constructor(step: FieldSelection | IndexSelection, outer: Projection | null, guards: Delivery | null) {
        this.step = step;
        this.outer = outer;
        this.guards = guards;
    }
}

class Delivery {
    readonly kind: "Delivery" = "Delivery";
    readonly site: NodeId;
    readonly loans = new List<Grant>();

    constructor(site: NodeId) { this.site = site; }
}

class Operand {
    readonly kind: "Operand" = "Operand";
    readonly site: NodeId;
    readonly access: Access;
    readonly required: TypeId | null;
    readonly origin: NodeId | null;
    readonly delivery: Delivery | null;
    readonly suffix: Projection | null;
    readonly presentOnly: boolean;

    constructor(site: NodeId, access: Access, required: TypeId | null, origin: NodeId | null,
        delivery: Delivery | null = null, suffix: Projection | null = null, presentOnly: boolean = false) {
        this.presentOnly = presentOnly;
        this.delivery = delivery;
        this.suffix = suffix;
        this.site = site;
        this.access = access;
        this.required = required;
        this.origin = origin;
    }
}

class Release {
    readonly kind: "Release" = "Release";
    readonly mark: uint32;

    constructor(mark: uint32) { this.mark = mark; }
}

class Selection {
    readonly kind: "Selection" = "Selection";
    readonly operand: Operand;
    readonly place: Place;
    readonly region: uint32 | null;

    constructor(operand: Operand, place: Place, region: uint32 | null) {
        this.operand = operand;
        this.place = place;
        this.region = region;
    }
}

class Grant {
    readonly site: NodeId;
    readonly access: Access;
    readonly place: Place;
    readonly region: uint32 | null;

    constructor(site: NodeId, access: Access, place: Place, region: uint32 | null) {
        this.region = region;
        this.site = site;
        this.access = access;
        this.place = place;
    }

    overlaps(other: Place): boolean {
        if (this.access === "Address" && other.depth >= this.place.depth) return false;
        const left = this.place.uncertain ?? this.place;
        const right = other.uncertain ?? other;
        return left.depth <= right.depth ? left.contains(right) : right.contains(left);
    }
}

class Grants {
    private active = new List<Grant>();
    private firstExclusive: uint32 | null = null;

    deliver(this: mut<Grants>, delivery: Delivery): void {
        for (let index: uint32 = 0; index < delivery.loans.count(); index += 1) {
            this.active.append(delivery.loans.at(index));
        }
    }

    untilReturn(): Release { return new Release(this.active.count()); }

    release(this: mut<Grants>, mark: uint32): void {
        while (this.active.count() > mark) this.active.pop();
        if (this.firstExclusive !== null && mark <= this.firstExclusive) this.firstExclusive = null;
    }

    acquire(this: mut<Grants>, syntax: Syntax, operand: Operand, place: Place, region: uint32 | null, reports: mut<Reports>): boolean {
        const site = syntax.span(operand.site);
        const exclusive = operand.access === "Mut" || operand.access === "Move";
        const start = exclusive ? 0 : this.firstExclusive ?? this.active.count();
        for (let index = start; index < this.active.count(); index += 1) {
            if (!reports.admitWork("access", 1, site)) return false;
            const prior = this.active.at(index);
            if (!exclusive && prior.access !== "Mut") continue;
            if (prior.region !== region || prior.place.root.index() !== place.root.index()) continue;
            const earlier = (prior.place.uncertain ?? prior.place).depth;
            const later = (place.uncertain ?? place).depth;
            const distance = earlier < later ? later - earlier : earlier - later;
            if (!reports.admitWork("access", distance, site)) return false;
            if (prior.overlaps(place)) {
                reports.report(Finding.access("ACCESS03", site, syntax.span(prior.site)));
                return false;
            }
        }
        if (operand.access === "Move" || operand.access === "Owned") return true;
        if (exclusive && this.firstExclusive === null) this.firstExclusive = this.active.count();
        if (operand.access !== "Evaluate") {
            const grant = new Grant(operand.site, operand.access, place, region);
            if (operand.delivery !== null) operand.delivery.loans.append(grant);
            else this.active.append(grant);
        }
        return true;
    }
}

type Task = Operand | Release | Delivery | Selection;

function scheduleCall(syntax: Syntax, bindings: Bindings, headers: Headers, pending: mut<List<Task>>,
    node: NodeId, action: Action, signature: TypeId): void {
    const types = headers.types();
    const target = action.kind === "SourceCall" || action.kind === "MethodCall" ? action.target.declaration
        : action.kind === "Construct" ? action.initializer?.declaration ?? null : null;
    const definition = target === null ? null : bindings.definition(target);
    for (let count = types.parameterCount(signature); count !== 0; count -= 1) {
        const slot = count - 1;
        const mode = types.parameterAccess(signature, slot);
        const exclusive = mode === "MutArgument";
        pending.append(new Operand(syntax.argument(node, slot), exclusive ? "Mut" : mode === "OwnedArgument" ? "Owned" : "Read",
            exclusive ? types.parameterType(signature, slot) : null,
            exclusive && definition !== null ? syntax.parameter(definition, slot) : null));
    }
    if (action.kind === "MethodCall" && action.target.access !== "Static") {
        pending.append(new Operand(action.target.base, action.target.access, null,
            syntax.receiver(bindings.definition(action.target.declaration))));
    } else if (action.kind === "ValueCall") {
        pending.append(new Operand(syntax.child(node, 0), "Read", null, null));
    }
}

export function forgetReplacements(syntax: Syntax, headers: Headers, builder: BodyBuilder, owner: NodeId,
    writes: mut<Initialization>, node: NodeId, action: Action, reports: mut<Reports>): boolean {
    const types = headers.types();
    const signature = selectedSignature(action);
    if (action.kind === "OperatorUpdate") {
        const left = builder.action(syntax.ungroup(syntax.child(node, 0)));
        return writes.invalidate(writes.locate(syntax, owner, left), false, syntax.span(node), reports);
    }
    if (action.kind === "MethodCall" && action.target.access === "Mut") {
        const base = builder.action(syntax.ungroup(action.target.base));
        const receiver = writes.locate(syntax, owner, base);
        if (!writes.invalidate(receiver, false, syntax.span(node), reports)) return false;
    }
    if (signature === null || !types.hasMutableInput(signature)) return true;
    if (!reports.admitWork("flow", types.parameterCount(signature), syntax.span(node))) return false;
    for (let slot: uint32 = 0; slot < types.parameterCount(signature); slot += 1) {
        if (types.parameterAccess(signature, slot) !== "MutArgument") continue;
        const argument = builder.action(syntax.ungroup(syntax.argument(node, slot)));
        const place = writes.locate(syntax, owner, argument);
        if (place === null) continue;
        const whole = place.storage.index() === types.parameterType(signature, slot).index();
        if (!writes.invalidate(place, whole, syntax.span(node), reports)) return false;
    }
    return true;
}

export function needsAccessCheck(headers: Headers, action: Action): boolean {
    if (action.kind === "ExplicitMove") return action.live;
    if (action.kind === "OperatorUpdate" || action.kind === "Compound"
        || (action.kind === "MethodCall" && (action.target.access === "Mut" || action.target.access === "Owned"))) return true;
    const signature = selectedSignature(action);
    return signature !== null && headers.types().hasNonReadInput(signature);
}

export function checkAccess(syntax: Syntax, bindings: Bindings, headers: Headers, owner: DeclarationId,
    builder: mut<BodyBuilder>, writes: mut<Initialization>, root: NodeId, inactive: PairIndex | null,
    reports: mut<Reports>): boolean {
    const held = new Grants();
    const definition = bindings.definition(owner);
    const pending = new List<Task>();
    pending.append(new Operand(root, "Evaluate", null, null));
    while (pending.count() !== 0) {
        let task = pending.pop();
        if (task.kind === "Release") {
            held.release(task.mark);
            continue;
        }
        if (task.kind === "Selection") {
            if (!held.acquire(syntax, task.operand, task.place, task.region, reports)) return false;
            continue;
        }
        const site = syntax.span(task.site);
        if (task.kind === "Delivery") {
            if (!reports.admitWork("access", task.loans.count(), site)) return false;
            held.deliver(task);
            continue;
        }
        if (!reports.admitWork("access", 1, site)) return false;
        let node = syntax.ungroup(task.site);
        let action = builder.action(node);
        if (action === null) return false;
        if (task.presentOnly && headers.types().kind(action.type) === "Absence") {
            task = new Operand(task.site, "Evaluate", null, null);
        }
        let place = writes.locate(syntax, definition, action);
        let suffix = task.suffix;
        if (task.access === "Owned" && (action.kind === "ParameterRead" || action.kind === "LocalRead"
            || action.kind === "FieldRead" || action.kind === "IndexRead" || action.kind === "Receiver")) {
            if (!supportsCopy(headers.types(), action.type, "ImplicitlyCopyable", reports, site)) {
                if (reports.stopped()) return false;
                const source = action.kind === "LocalRead" ? syntax.child(action.local, 0)
                    : action.kind === "ParameterRead" ? syntax.parameter(definition, action.parameter)
                    : action.kind === "FieldRead" ? bindings.nameNode(action.field)
                    : action.kind === "IndexRead" ? syntax.child(node, 0)
                    : syntax.receiver(definition) ?? definition;
                reports.report(Finding.mismatch("BODY04", site, syntax.span(source), "ImplicitlyCopyable",
                    headers.types().kind(action.type)));
                return false;
            }
            builder.copyInput(node, action);
        }
        if (task.access === "Mut") {
            const related = task.origin === null ? null : syntax.span(task.origin);
            if (place !== null && !reports.admitWork("access", place.depth, site)) return false;
            if (place === null || !writable(syntax, bindings, headers, owner, builder, node)) {
                reports.report(Finding.access("ACCESS01", site, related));
                return false;
            }
            const required = task.required ?? action.type;
            if (required.index() !== place.storage.index()) {
                const kind = headers.types().kind(action.type);
                if (required.index() !== action.type.index() || kind === "Absence" || kind === "Union"
                    || kind === "Variable" || kind === "Application" || kind === "Never") {
                    reports.report(Finding.access("ACCESS02", site, related));
                    return false;
                }
                builder.takePayload(task.site);
            }
        }

        if (place !== null) {
            const region = inactive?.lookup(node.index(), 0) ?? null;
            const indexed = place.indexed;
            while (suffix !== null) {
                if (!reports.admitWork("access", 1, site)) return false;
                const step = suffix.step;
                switch (step.kind) {
                    case "IndexRead": case "IndexPlace": case "IndexCopy":
                        place = writes.places().element(place, step.index, step.storage);
                        break;
                    case "FieldRead": case "FieldPlace": case "FieldCopy":
                        place = writes.places().project(place, step.field, step.storage);
                        break;
                }
                if (suffix.guards !== null) suffix.guards.loans.append(new Grant(task.site, "Address", place, region));
                suffix = suffix.outer;
            }
            if (!indexed) {
                if (!held.acquire(syntax, task, place, region, reports)) return false;
                continue;
            }
            pending.append(new Selection(task, place, region));
            pending.append(held.untilReturn());
            if (!held.acquire(syntax, new Operand(task.site, "Address", null, null), place, region, reports)) return false;
        }
        let delivery = task.delivery;
        let guards: Delivery | null = null;
        if (place === null && task.access === "Read" && delivery === null
            && (action.kind === "Conditional" || action.kind === "Coalesce" || action.kind === "FieldRead" || action.kind === "IndexRead")) {
            delivery = new Delivery(task.site);
            pending.append(delivery);
        }
        while (action.kind === "FieldRead" || action.kind === "FieldPlace" || action.kind === "FieldCopy"
            || action.kind === "IndexRead" || action.kind === "IndexPlace" || action.kind === "IndexCopy") {
            if (!reports.admitWork("access", 1, site)) return false;
            let protect: Delivery | null = null;
            if (syntax.kind(node) === "Index") {
                if (place === null && guards === null) {
                    guards = new Delivery(task.site);
                    protect = guards;
                    pending.append(held.untilReturn());
                }
                pending.append(new Operand(syntax.child(node, 1), "Evaluate", null, null));
            }
            if (place === null) suffix = new Projection(action, suffix, protect);
            node = syntax.ungroup(syntax.child(node, 0));
            action = builder.action(node);
            if (action === null) return false;
        }

        if (place !== null) continue;
        if (guards !== null) pending.append(guards);
        if (action.kind === "Closure") continue;
        if (action.kind === "Branch") {
            const test = syntax.kind(node) === "If" ? syntax.child(node, 0) : syntax.loopTest(node);
            if (test !== null) {
                if (!reports.admitWork("access", 1, site)) return false;
                pending.append(new Operand(test, "Evaluate", null, null));
            }
            continue;
        }
        const count = syntax.childCount(node);
        if (!reports.admitWork("access", count, site)) return false;
        const signature = action.kind === "OperatorUpdate" ? null : selectedSignature(action);
        if (action.kind === "Conditional" || action.kind === "Coalesce") {
            const start = count - 2;
            const copy = task.access === "Owned" && suffix === null;
            for (let index = count; index > start; index -= 1) {
                const presentOnly = task.presentOnly || (action.kind === "Coalesce" && index === 1);
                pending.append(new Operand(syntax.child(node, index - 1), copy ? "Owned" : delivery !== null ? "Read" : "Evaluate",
                    null, null, delivery, suffix, presentOnly));
            }
            if (start === 1) pending.append(new Operand(syntax.child(node, 0), "Evaluate", null, null));
        } else if (action.kind === "ExplicitMove") {
            if (action.live) pending.append(new Operand(syntax.argument(node, 0), "Move", null, null));
        } else if (signature !== null) {
            pending.append(held.untilReturn());
            scheduleCall(syntax, bindings, headers, pending, node, action, signature);
        } else if (action.kind === "OperatorUpdate" || action.kind === "Compound" || action.kind === "ReplaceIndex" || action.kind === "ReplaceField" || action.kind === "InitializeField" || action.kind === "ConditionalFieldWrite") {
            pending.append(held.untilReturn());
            pending.append(new Operand(syntax.child(node, 1), "Evaluate", null, null));
            pending.append(new Operand(syntax.child(node, 0), action.kind === "Compound" || action.kind === "OperatorUpdate" ? "Mut" : "Address", null, null));
        } else if (action.kind !== "DeclareLocal" && action.kind !== "Construct" && action.kind !== "Comptime" && action.kind !== "FixedArrayZero") {
            const start = action.kind === "BindLocal" ? count - 1
                : action.kind === "ConditionalLocalWrite" || action.kind === "ReplaceLocal" || action.kind === "InitializeLocal"
                    || action.kind === "ReplaceParameter" || action.kind === "InitializeParameter" || action.kind === "ConditionalParameterWrite"
                    || action.kind === "CheckOverflow" || action.kind === "FixedArrayElements" ? 1 : 0;
            for (let index = count; index > start; index -= 1) {
                pending.append(new Operand(syntax.child(node, index - 1), "Evaluate", null, null));
            }
        }
    }
    return true;
}
