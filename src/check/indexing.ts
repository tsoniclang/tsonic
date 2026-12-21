import type { ExpressionPosition } from "./position.js";
import type { Bindings } from "../binding/scopes.js";
import type { Fact } from "../evaluate/frame.js";
import type { ScalarFacts } from "../evaluate/constants.js";
import type { DeclarationId, InstanceId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import { supportsCopy } from "../types/relations.js";
import type { BodyBuilder } from "./contexts.js";
import type { LocalFlow } from "./locals.js";
import { writable } from "./members.js";
import { IndexSelection } from "./operations.js";

function ordinal(fact: Fact): uint32 | null {
    if (fact === "Dynamic" || fact === "Fault") return null;
    if (fact === true || fact === false || fact === "Absence" || fact.kind !== "Number" || fact.domain !== "UInt32") {
        throw new Error("Expected a uint32 index");
    }
    return fact.bits.low;
}

function within(syntax: Syntax, types: Types, node: NodeId, extent: TypeId, value: uint32, reports: mut<Reports>): boolean {
    const size = types.size(extent);
    if (size === null || value < size) return true;
    reports.report(Finding.bound("INDEX01", syntax.span(syntax.child(node, 1)), syntax.span(syntax.child(node, 0)), size, value));
    return false;
}

export function checkIndex(syntax: Syntax, builder: mut<BodyBuilder>, types: Types, facts: mut<ScalarFacts>, node: NodeId,
    instance: InstanceId | null, reports: mut<Reports>): boolean {
    const source = builder.actionType(syntax.child(node, 0));
    const action = builder.action(node);
    if (source === null || action === null || (action.kind !== "IndexRead" && action.kind !== "IndexCopy" && action.kind !== "IndexPlace")
        || action.bounded) throw new Error("Invalid deferred index");
    if (instance === null && (action.kind === "IndexPlace" || action.place !== null || !action.dynamic())) {
        throw new Error("Invalid deferred module read");
    }
    const base = instance === null ? source : builder.instances.request(instance).type(types, source);
    const extent = types.extent(base);
    if (action.index !== null) return within(syntax, types, node, extent, action.index, reports);
    const fact = facts.query(syntax, builder, types, syntax.child(node, 1), reports, "Operand");
    if (fact === null) return false;
    const value = ordinal(fact);
    if (value === null) return true;
    if (!within(syntax, types, node, extent, value, reports)) return false;
    if (instance === null) builder.settleIndex(node, value);
    else builder.instances.edit(instance).recordIndex(node, value);
    return true;
}

export function selectIndex(syntax: Syntax, bindings: Bindings, owner: DeclarationId, headers: Headers, node: NodeId,
    builder: BodyBuilder, locals: mut<LocalFlow>, position: ExpressionPosition, owned: boolean,
    reports: mut<Reports>): IndexSelection | null {
    const base = syntax.child(node, 0);
    const subscript = syntax.child(node, 1);
    const receiver = builder.delivered(syntax, base);
    const array = builder.action(receiver);
    const input = builder.action(subscript);
    if (array === null || input === null) return null;
    const types = headers.types();
    const kind = types.kind(array.type);
    if (kind !== "FixedArray") {
        reports.report(Finding.mismatch("INDEX02", syntax.span(base), null, "FixedArray", kind));
        return null;
    }
    const extent = types.extent(array.type);
    const domain = types.kind(input.type);
    const bounded = domain === "Fin" && types.extent(input.type).index() === extent.index();
    let index: uint32 | null = null;
    if (domain === "UInt32" || domain === "Never") {
        const fact = locals.constants().query(syntax, builder, types, subscript, reports, "Operand");
        if (fact === null) return null;
        index = ordinal(fact);
        if (index !== null && !within(syntax, types, node, extent, index, reports)) return null;
    } else if (!bounded) {
        reports.report(Finding.mismatch("INDEX02", syntax.span(subscript), syntax.span(base), "UInt32", domain));
        return null;
    }
    const element = types.argument(array.type, 0);
    const writes = locals.writes;
    const root = writes.projectionBase(syntax, bindings.definition(owner), types, receiver, array);
    const place = root === null ? null : writes.places().element(root, index, element);
    const view = place === null || position.write() ? element : writes.view(place);
    if (builder.preparation.trial()) return new IndexSelection("IndexRead", view, element, place, index, bounded);
    if (position.destination()) {
        if (place === null || !writable(syntax, bindings, headers, owner, builder, base)) {
            reports.report(Finding.member("FIELD06", syntax.span(node), syntax.span(base)));
            return null;
        }
    } else if (owned && !supportsCopy(types, view, "ImplicitlyCopyable", reports, syntax.span(node))) {
        if (!reports.stopped()) {
            reports.report(Finding.mismatch("BODY04", syntax.span(node), syntax.span(base), "ImplicitlyCopyable", types.kind(view)));
        }
        return null;
    }
    return new IndexSelection(position.destination() ? "IndexPlace" : owned ? "IndexCopy" : "IndexRead",
        view, element, place, index, bounded);
}
