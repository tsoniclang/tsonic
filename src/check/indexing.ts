import { implicitCopy, supportsCopy } from "../types/relations.js";
import { issueBODY04, issueFIELD06, issueINDEX01, issueINDEX02 } from "../diagnostics/codes.js";
import { kindFin, kindFixedArray, kindNever, kindUInt32 } from "../types/domains.js";
import { typeName } from "../types/type-names.js";
import { actIndexCopy, actIndexPlace, actIndexRead } from "./action-kinds.js";
import type { ExpressionPosition } from "./position.js";
import type { Bindings } from "../names/scopes.js";
import { type Scalar } from "../types/value.js";
import type { ScalarFacts } from "../evaluate/constants.js";
import { type DeclarationId } from "../names/declaration.js";
import { type InstanceId } from "../base/ids.js";
import { type TypeId } from "../types/type-rows.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import type { BodyBuilder } from "./contexts.js";
import type { LocalFlow } from "./locals.js";
import { writable } from "./members.js";
import type { Action } from "./action-columns.js";

function ordinal(fact: Scalar | null): uint32 | null {
    if (fact === null) return null;
    if (!fact.kind.same(kindUInt32)) {
        throw new Error("Expected a uint32 index");
    }
    return fact.bits.low;
}

function within(syntax: Syntax, types: Types, node: NodeId, extent: TypeId, value: uint32, reports: mut<Reports>): boolean {
    const size = types.size(extent);
    if (size === null || value < size) return true;
    reports.report(Finding.difference(issueINDEX01, syntax.span(syntax.child(node, 1)),
        syntax.span(syntax.child(node, 0)), size, value));
    return false;
}

export function checkIndex(syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, facts: mut<ScalarFacts>, node: NodeId,
    instance: InstanceId | null, reports: mut<Reports>): boolean {
    const source = builder.actionType(syntax.child(node, 0));
    const action = builder.action(node);
    if (source === null || action === null || (!action.kind.same(actIndexRead) && !action.kind.same(actIndexCopy) && !action.kind.same(actIndexPlace))
        || builder.output.ops.index.get(action).bounded) throw new Error("Invalid deferred index");
    if (instance === null && (action.kind.same(actIndexPlace) || builder.output.ops.index.get(action).place !== null || !builder.output.ops.index.get(action).dynamic())) {
        throw new Error("Invalid deferred module read");
    }
    const base = instance === null ? source : builder.output.instances.request(instance).type(headers.types(), source);
    const extent = headers.types().extent(base);
    const settled = builder.output.ops.index.get(action).index;
    if (settled !== null) return within(syntax, headers.types(), node, extent, settled, reports);
    const fact = facts.operand(syntax, builder, headers, syntax.child(node, 1), reports);
    if (fact === null) return false;
    const value = ordinal(fact.number());
    if (value === null) return true;
    if (!within(syntax, headers.types(), node, extent, value, reports)) return false;
    if (instance === null) builder.settleIndex(node, value);
    else builder.output.instances.edit(instance).recordIndex(node, value);
    return true;
}

export function selectIndex(syntax: Syntax, bindings: Bindings, owner: DeclarationId, headers: mut<Headers>, node: NodeId,
    builder: mut<BodyBuilder>, locals: mut<LocalFlow>, position: ExpressionPosition, owned: boolean,
    reports: mut<Reports>): Action | null {
    const base = syntax.child(node, 0);
    const subscript = syntax.child(node, 1);
    const receiver = builder.delivered(syntax, base);
    const storage = builder.actionType(receiver);
    const input = builder.actionType(subscript);
    if (storage === null || input === null) return null;
    const kind = headers.types().kind(storage);
    if (!kind.same(kindFixedArray)) {
        reports.report(Finding.difference(issueINDEX02, syntax.span(base), null, "FixedArray", typeName(kind)));
        return null;
    }
    const extent = headers.types().extent(storage);
    const domain = headers.types().kind(input);
    const bounded = domain.same(kindFin) && headers.types().extent(input).position === extent.position;
    let index: uint32 | null = null;
    if (domain.same(kindUInt32) || domain.same(kindNever)) {
        const fact = locals.constants().operand(syntax, builder, headers, subscript, reports);
        if (fact === null) return null;
        index = ordinal(fact.number());
        if (index !== null && !within(syntax, headers.types(), node, extent, index, reports)) return null;
    } else if (!bounded) {
        reports.report(Finding.difference(issueINDEX02, syntax.span(subscript), syntax.span(base), "UInt32", typeName(domain)));
        return null;
    }
    const array = builder.action(receiver);
    if (array === null) throw new Error("Missing checked array");
    const element = headers.types().argument(storage, 0);
    const root = locals.writes.projectionBase(builder.output.ops, syntax, bindings.definition(owner), headers.types(), receiver, array);
    const place = root === null ? null : locals.writes.places().element(root, index, element);
    const view = place === null || position.write() ? element : locals.writes.view(place);
    if (builder.preparation.trial()) return builder.output.ops.addIndexSelection(actIndexRead, view, element, place, index, bounded);
    if (position.destination()) {
        if (place === null || !writable(syntax, bindings, headers, owner, builder, base)) {
            reports.report(Finding.plain(issueFIELD06, syntax.span(node), syntax.span(base)));
            return null;
        }
    } else if (owned && !supportsCopy(headers.types(), view, implicitCopy, reports, syntax.span(node))) {
        if (!reports.stopped()) {
            reports.report(Finding.difference(issueBODY04, syntax.span(node),
                syntax.span(base), "ImplicitlyCopyable", typeName(headers.types().kind(view))));
        }
        return null;
    }
    return builder.output.ops.addIndexSelection(position.destination() ? actIndexPlace : owned ? actIndexCopy : actIndexRead,
        view, element, place, index, bounded);
}
