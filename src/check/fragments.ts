import { legacyFieldType, legacyKind, legacyParameter, legacyReadonlyField, legacyUngroup, formConst,
    formMethod } from "../syntax/legacy.js";
import { chargeAccess, chargeFlow } from "../diagnostics/dimensions.js";
import { issueMOVE02 } from "../diagnostics/codes.js";
import { actArrowParameter, actFieldRead, actLocalRead, actParameterRead, actReceiver } from "./action-kinds.js";
import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";
import type { ImplicitlyCopyable, borrow, mut, owned, uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { Headers } from "../signatures/headers.js";
import type { Action } from "./action-columns.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import type { Place, PlaceId, Places } from "./places.js";

export function ownedRoot(syntax: Syntax, bindings: Bindings, headers: Headers, owner: DeclarationId, builder: BodyBuilder, action: Action): NodeId | null {
    if (action.kind.same(actLocalRead)) {
        if (!builder.output.ops.local.get(action).access.value()) return null;
        const binding = builder.action(builder.output.ops.local.get(action).local);
        return binding !== null && binding.kind.same(actArrowParameter) && !builder.output.ops.arrow.get(binding).access.owned() ? null : builder.output.ops.local.get(action).local;
    }
    if (action.kind.same(actParameterRead) && headers.types().parameterAccess(headers.callableType(syntax, owner), builder.output.ops.parameter.get(action).parameter).owned()) {
        return legacyParameter(syntax, bindings.definition(owner), builder.output.ops.parameter.get(action).parameter);
    }
    if (action.kind.same(actReceiver) && legacyKind(syntax, bindings.definition(owner)).same(formMethod)
        && headers.receiverAccess(syntax, owner).owned()) return bindings.definition(owner);
    return null;
}

export function extractable(syntax: Syntax, bindings: Bindings, headers: Headers, owner: DeclarationId, builder: BodyBuilder, input: NodeId,
    reports: mut<Reports>): boolean {
    const site = syntax.span(input);
    const leaf = legacyUngroup(syntax, input);
    let current = leaf;
    while (true) {
        if (!reports.admitWork(chargeAccess, 1, site)) return false;
        const action = builder.action(current);
        if (action === null) return false;
        if (!action.kind.same(actFieldRead)) {
            const root = ownedRoot(syntax, bindings, headers, owner, builder, action);
            return root !== null && !legacyKind(syntax, root).same(formConst) && (action.kind.same(actReceiver)
                || ((action.kind.same(actLocalRead) || action.kind.same(actParameterRead)) && action.type.position === builder.output.ops.storageOf(action).position));
        }
        if ((current.position !== leaf.position && action.type.position !== builder.output.ops.field.get(action).storage.position)
            || legacyReadonlyField(syntax, bindings.definition(builder.output.ops.field.get(action).field))
            || !headers.loanAccess(bindings, legacyFieldType(syntax, bindings.definition(builder.output.ops.field.get(action).field))).value()) return false;
        current = legacyUngroup(syntax, syntax.child(current, 0));
    }
}

export class FragmentId implements ImplicitlyCopyable {
    private readonly position: uint32;

    constructor(position: uint32) { this.position = position; }
    index(): uint32 { return this.position; }
}

class Fragment {
    readonly place: Place;
    readonly origin: Span;
    readonly terminal: boolean;
    readonly boundary: NodeId;
    position: uint32 | null;

    constructor(place: Place, origin: Span, terminal: boolean, boundary: NodeId) {
        this.position = null;
        this.boundary = boundary;
        this.terminal = terminal;
        this.place = place;
        this.origin = origin;
    }
}

export class Holes {
    private records: List<Fragment>;
    private active: List<FragmentId>;

    constructor() {
        this.records = createList<Fragment>();
        this.active = createList<FragmentId>();
    }

    register(this: mut<Holes>, place: Place, origin: Span, terminal: boolean, boundary: NodeId): FragmentId {
        const id = new FragmentId(rowCount(this.records));
        appendRow(this.records, new Fragment(place, origin, terminal, boundary));
        return id;
    }

    set(this: mut<Holes>, id: FragmentId, ready: boolean): void {
        const index = rowAt(this.records, id.index()).position;
        if (index === null) {
            if (!ready) {
                editRow(this.records, id.index()).position = rowCount(this.active);
                appendRow(this.active, id);
            }
        } else if (ready) {
            const last = popRow(this.active);
            if (index < rowCount(this.active)) {
                replaceRow(this.active, index, last);
                editRow(this.records, last.index()).position = index;
            }
            editRow(this.records, id.index()).position = null;
        }
    }

    count(): uint32 { return rowCount(this.active); }

    private at(index: owned<uint32>): borrow<Fragment> {
        return rowAt(this.records, rowAt(this.active, index).index());
    }

    leaving(index: uint32, boundary: NodeId): PlaceId | null {
        const fragment = this.at(index);
        return !fragment.terminal && fragment.boundary.position >= boundary.position ? fragment.place.id : null;
    }

    first(): Span | null { return rowCount(this.active) === 0 ? null : this.at(0).origin; }

    outstanding(boundary: NodeId, site: Span, reports: mut<Reports>): Span | null {
        for (let index: uint32 = 0; index < rowCount(this.active); index += 1) {
            if (!reports.admitWork(chargeFlow, 1, site)) return null;
            if (this.leaving(index, boundary) !== null) return this.at(index).origin;
        }
        return null;
    }

    complete(boundary: NodeId, site: Span, reports: mut<Reports>): boolean {
        const origin = this.outstanding(boundary, site, reports);
        if (origin === null) return !reports.stopped();
        if (reports.admitWork(chargeFlow, 1, site)) reports.report(Finding.plain(issueMOVE02, site, origin));
        return false;
    }

    available(paths: Places, place: Place, installing: boolean, site: Span, reports: mut<Reports>): boolean {
        for (let index: uint32 = 0; index < rowCount(this.active); index += 1) {
            if (!reports.admitWork(chargeFlow, 1, site)) return false;
            const hole = this.at(index);
            const path = hole.place;
            if (place.root.position !== path.root.position || (installing && !hole.terminal && path.id.index() === place.id.index())) continue;
            const shorter = place.depth < path.depth ? place : path;
            const longer = place.depth < path.depth ? path : place;
            if (!reports.admitWork(chargeFlow, longer.depth - shorter.depth, site)) return false;
            if (paths.contains(shorter, longer)) {
                reports.report(Finding.plain(issueMOVE02, site, hole.origin));
                return false;
            }
        }
        return true;
    }
}
