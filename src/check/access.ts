import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { writable } from "./members.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization } from "./initialization.js";
import { type Action, selectedSignature } from "./operations.js";

type Access = "Evaluate" | "Read" | "Mut" | "Address";

class Operand {
    readonly kind: "Operand" = "Operand";
    readonly site: NodeId;
    readonly access: Access;
    readonly required: TypeId | null;
    readonly origin: NodeId | null;

    constructor(site: NodeId, access: Access, required: TypeId | null, origin: NodeId | null) {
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

class Place {
    readonly operand: Operand;
    readonly root: NodeId;
    readonly path: List<DeclarationId>;

    constructor(operand: Operand, root: NodeId, path: List<DeclarationId>) {
        this.operand = operand;
        this.root = root;
        this.path = path;
    }

    overlaps(other: Place): boolean {
        let left = this.path.count();
        let right = other.path.count();
        if (this.operand.access === "Address" && right >= left) return false;
        while (left !== 0 && right !== 0) {
            left -= 1;
            right -= 1;
            if (this.path.at(left).index() !== other.path.at(right).index()) return false;
        }
        return true;
    }
}

class Grants {
    private active = new List<Place>();
    private firstExclusive: uint32 | null = null;

    untilReturn(): Release { return new Release(this.active.count()); }

    release(this: mut<Grants>, mark: uint32): void {
        while (this.active.count() > mark) this.active.pop();
        if (this.firstExclusive !== null && mark <= this.firstExclusive) this.firstExclusive = null;
    }

    acquire(this: mut<Grants>, syntax: Syntax, place: Place, reports: mut<Reports>): boolean {
        const site = syntax.span(place.operand.site);
        const exclusive = place.operand.access === "Mut";
        const start = exclusive ? 0 : this.firstExclusive ?? this.active.count();
        for (let index = start; index < this.active.count(); index += 1) {
            if (!reports.admitWork("access", 1, site)) return false;
            const prior = this.active.at(index);
            if (!exclusive && prior.operand.access !== "Mut") continue;
            if (prior.root.index() !== place.root.index()) continue;
            if (!reports.admitWork("access", place.path.count(), site)) return false;
            if (prior.overlaps(place)) {
                reports.report(Finding.access("ACCESS03", site, syntax.span(prior.operand.site)));
                return false;
            }
        }
        if (exclusive && this.firstExclusive === null) this.firstExclusive = this.active.count();
        if (place.operand.access !== "Evaluate") this.active.append(place);
        return true;
    }
}

type Task = Operand | Release;

function scheduleCall(syntax: Syntax, bindings: Bindings, headers: Headers, pending: mut<List<Task>>,
    node: NodeId, action: Action, signature: TypeId): void {
    const types = headers.types();
    const target = action.kind === "SourceCall" || action.kind === "MethodCall" ? action.target.declaration
        : action.kind === "Construct" ? action.initializer?.declaration ?? null : null;
    const definition = target === null ? null : bindings.definition(target);
    for (let count = types.parameterCount(signature); count !== 0; count -= 1) {
        const slot = count - 1;
        const exclusive = types.parameterAccess(signature, slot) === "MutArgument";
        pending.append(new Operand(syntax.argument(node, slot), exclusive ? "Mut" : "Read",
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
    if (signature === null || !types.hasMutableInput(signature)) return true;
    if (!reports.admitWork("flow", types.parameterCount(signature), syntax.span(node))) return false;
    for (let slot: uint32 = 0; slot < types.parameterCount(signature); slot += 1) {
        if (types.parameterAccess(signature, slot) !== "MutArgument") continue;
        const argument = builder.action(syntax.ungroup(syntax.argument(node, slot)));
        if (argument?.kind !== "LocalRead" && argument?.kind !== "ParameterRead") continue;
        if (argument.storage.index() !== types.parameterType(signature, slot).index()) continue;
        if (argument.kind === "LocalRead") writes.invalidate(argument.local, argument.storage);
        if (argument.kind === "ParameterRead") writes.invalidate(syntax.parameter(owner, argument.parameter), argument.storage);
    }
    return true;
}

export function needsAccessCheck(headers: Headers, action: Action): boolean {
    if (action.kind === "OperatorUpdate" || action.kind === "Compound" || (action.kind === "MethodCall" && action.target.access === "Mut")) return true;
    const signature = selectedSignature(action);
    return signature !== null && headers.types().hasMutableInput(signature);
}

export function checkAccess(syntax: Syntax, bindings: Bindings, headers: Headers, owner: DeclarationId,
    builder: mut<BodyBuilder>, root: NodeId, reports: mut<Reports>): boolean {
    const held = new Grants();
    const empty = new List<DeclarationId>();
    const pending = new List<Task>();
    pending.append(new Operand(root, "Evaluate", null, null));
    while (pending.count() !== 0) {
        const task = pending.pop();
        if (task.kind === "Release") {
            held.release(task.mark);
            continue;
        }
        const site = syntax.span(task.site);
        if (!reports.admitWork("access", 1, site)) return false;
        let node = syntax.ungroup(task.site);
        let action = builder.action(node);
        if (action === null) return false;
        if (task.access === "Mut") {
            const related = task.origin === null ? null : syntax.span(task.origin);
            if (!writable(syntax, bindings, headers, owner, builder, node)) {
                reports.report(Finding.access("ACCESS01", site, related));
                return false;
            }
            const storage = action.kind === "LocalRead" || action.kind === "ParameterRead" ? action.storage : action.type;
            if (task.required !== null && task.required.index() !== storage.index()) {
                const kind = headers.types().kind(action.type);
                if (task.required.index() !== action.type.index() || kind === "Absence" || kind === "Union"
                    || kind === "Variable" || kind === "Application" || kind === "Never") {
                    reports.report(Finding.access("ACCESS02", site, related));
                    return false;
                }
                builder.takePayload(task.site);
            }
        }

        let path: List<DeclarationId> | null = null;
        while (action.kind === "FieldRead" || action.kind === "FieldPlace" || action.kind === "FieldCopy") {
            if (!reports.admitWork("access", 1, site)) return false;
            if (path === null) path = new List<DeclarationId>();
            path.append(action.field);
            node = syntax.ungroup(syntax.child(node, 0));
            action = builder.action(node);
            if (action === null) return false;
        }
        const binding = action.kind === "LocalRead" || action.kind === "LocalCopy" || action.kind === "LocalPlace"
            ? action.local : action.kind === "ParameterRead" || action.kind === "ParameterPlace" || action.kind === "ParameterCopy"
            ? syntax.parameter(bindings.definition(owner), action.parameter)
            : action.kind === "Receiver" || action.kind === "ReceiverCopy" ? bindings.definition(owner) : null;
        if (binding !== null) {
            if (!held.acquire(syntax, new Place(task, binding, path ?? empty), reports)) return false;
            continue;
        }

        const count = action.kind === "Branch" ? 1 : syntax.childCount(node);
        if (!reports.admitWork("access", count, site)) return false;
        const signature = action.kind === "OperatorUpdate" ? null : selectedSignature(action);
        if (signature !== null) {
            pending.append(held.untilReturn());
            scheduleCall(syntax, bindings, headers, pending, node, action, signature);
        } else if (action.kind === "OperatorUpdate" || action.kind === "Compound" || action.kind === "ReplaceField" || action.kind === "InitializeField" || action.kind === "ConditionalFieldWrite") {
            pending.append(held.untilReturn());
            pending.append(new Operand(syntax.child(node, 1), "Evaluate", null, null));
            pending.append(new Operand(syntax.child(node, 0), action.kind === "Compound" || action.kind === "OperatorUpdate" ? "Mut" : "Address", null, null));
        } else if (action.kind !== "DeclareLocal" && action.kind !== "Construct") {
            const start = action.kind === "BindLocal" ? count - 1
                : action.kind === "ConditionalLocalWrite" || action.kind === "ReplaceLocal" || action.kind === "ReplaceParameter" || action.kind === "InitializeLocal"
                    || action.kind === "CheckOverflow" ? 1 : 0;
            for (let index = count; index > start; index -= 1) {
                pending.append(new Operand(syntax.child(node, index - 1), "Evaluate", null, null));
            }
        }
    }
    return true;
}
