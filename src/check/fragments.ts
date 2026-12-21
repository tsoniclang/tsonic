import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { Headers } from "../signatures/headers.js";
import type { Action } from "./operations.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import type { Place, Places } from "./places.js";

export function ownedRoot(syntax: Syntax, bindings: Bindings, headers: Headers, owner: DeclarationId, builder: BodyBuilder, action: Action): NodeId | null {
    if (action.kind === "LocalRead") {
        if (action.access !== "Value") return null;
        const binding = builder.action(action.local);
        return binding !== null && binding.kind === "ArrowParameter" && binding.access !== "OwnedArgument" ? null : action.local;
    }
    if (action.kind === "ParameterRead" && headers.types().parameterAccess(headers.callableType(owner), action.parameter) === "OwnedArgument") {
        return syntax.parameter(bindings.definition(owner), action.parameter);
    }
    if (action.kind === "Receiver" && syntax.kind(bindings.definition(owner)) === "Method"
        && headers.receiverAccess(owner) === "Owned") return bindings.definition(owner);
    return null;
}

export function extractable(syntax: Syntax, bindings: Bindings, headers: Headers, owner: DeclarationId, builder: BodyBuilder, input: NodeId,
    reports: mut<Reports>): boolean {
    const site = syntax.span(input);
    const leaf = syntax.ungroup(input);
    let current = leaf;
    while (true) {
        if (!reports.admitWork("access", 1, site)) return false;
        const action = builder.action(current);
        if (action === null) return false;
        if (action.kind !== "FieldRead") {
            const root = ownedRoot(syntax, bindings, headers, owner, builder, action);
            return root !== null && syntax.kind(root) !== "Const" && (action.kind === "Receiver"
                || ((action.kind === "LocalRead" || action.kind === "ParameterRead") && action.type.index() === action.storage.index()));
        }
        if ((current.index() !== leaf.index() && action.type.index() !== action.storage.index())
            || syntax.readonlyField(bindings.definition(action.field))
            || headers.loanAccess(bindings, syntax.fieldType(bindings.definition(action.field))) !== "Value") return false;
        current = syntax.ungroup(syntax.child(current, 0));
    }
}

export class Fragment {
    readonly place: Place;
    readonly origin: Span;
    readonly terminal: boolean;
    position: uint32 | null;

    readonly boundary: NodeId;

    constructor(place: Place, origin: Span, terminal: boolean, boundary: NodeId) {
        this.position = null;
        this.boundary = boundary;
        this.terminal = terminal;
        this.place = place;
        this.origin = origin;
    }
}

export class Holes {
    private active: List<Fragment>;

    constructor() {
        this.active = createList<Fragment>();
    }

    set(this: mut<Holes>, fragment: mut<Fragment>, ready: boolean): void {
        const index = fragment.position;
        if (index === null) {
            if (!ready) {
                fragment.position = rowCount(this.active);
                appendRow(this.active, fragment);
            }
        } else if (ready) {
            const last = popRow(this.active);
            if (index < rowCount(this.active)) {
                replaceRow(this.active, index, last);
                last.position = index;
            }
            fragment.position = null;
        }
    }

    count(): uint32 { return rowCount(this.active); }

    leaving(index: uint32, boundary: NodeId): Fragment | null {
        const fragment = rowAt(this.active, index);
        return !fragment.terminal && fragment.boundary.index() >= boundary.index() ? fragment : null;
    }

    first(): Span | null { return rowCount(this.active) === 0 ? null : rowAt(this.active, 0).origin; }

    outstanding(boundary: NodeId, site: Span, reports: mut<Reports>): Span | null {
        for (let index: uint32 = 0; index < rowCount(this.active); index += 1) {
            if (!reports.admitWork("flow", 1, site)) return null;
            const fragment = this.leaving(index, boundary);
            if (fragment !== null) return fragment.origin;
        }
        return null;
    }

    complete(boundary: NodeId, site: Span, reports: mut<Reports>): boolean {
        const origin = this.outstanding(boundary, site, reports);
        if (origin === null) return !reports.stopped();
        if (reports.admitWork("flow", 1, site)) reports.report(Finding.access("MOVE02", site, origin));
        return false;
    }

    available(paths: Places, place: Place, installing: boolean, site: Span, reports: mut<Reports>): boolean {
        for (let index: uint32 = 0; index < rowCount(this.active); index += 1) {
            if (!reports.admitWork("flow", 1, site)) return false;
            const hole = rowAt(this.active, index);
            const path = hole.place;
            if (place.root.index() !== path.root.index() || (installing && !hole.terminal && path.id.index() === place.id.index())) continue;
            const shorter = place.depth < path.depth ? place : path;
            const longer = place.depth < path.depth ? path : place;
            if (!reports.admitWork("flow", longer.depth - shorter.depth, site)) return false;
            if (paths.contains(shorter, longer)) {
                reports.report(Finding.access("MOVE02", site, hole.origin));
                return false;
            }
        }
        return true;
    }
}
