import type { Bindings } from "../binding/scopes.js";
import type { ScalarFacts } from "../evaluate/constants.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import { supportsCopy } from "../types/relations.js";
import type { BodyBuilder } from "./contexts.js";
import type { Instance } from "./instances.js";
import type { LocalFlow } from "./locals.js";
import { writable } from "./members.js";
import { IndexSelection } from "./operations.js";

function within(syntax: Syntax, builder: BodyBuilder, types: Types, facts: mut<ScalarFacts>, node: NodeId,
    extent: TypeId, known: uint32 | "Dynamic", reports: mut<Reports>): uint32 | "Dynamic" | null {
    const input = syntax.child(node, 1);
    let value = known;
    if (value === "Dynamic") {
        const fact = facts.query(syntax, builder, types, input, reports, "Operand");
        if (fact === null) return null;
        if (fact === "Dynamic" || fact === "Fault") return "Dynamic";
        if (fact === true || fact === false || fact === "Absence" || fact.kind !== "Number" || fact.domain !== "UInt32") {
            throw new Error("Expected a uint32 index");
        }
        value = fact.bits.low;
    }
    const size = types.size(extent);
    if (size === null || value < size) return value;
    reports.report(Finding.bound("INDEX01", syntax.span(input), syntax.span(syntax.child(node, 0)), size, value,
        facts.specialization()));
    return null;
}

export function checkIndex(syntax: Syntax, builder: BodyBuilder, types: Types, facts: mut<ScalarFacts>, node: NodeId,
    instance: mut<Instance> | null, reports: mut<Reports>): boolean {
    const source = builder.action(syntax.child(node, 0));
    const action = builder.action(node);
    if (source === null || (action?.kind !== "IndexRead" && action?.kind !== "IndexCopy" && action?.kind !== "IndexPlace")
        || action.index === "Bounded") throw new Error("Invalid deferred index");
    if (instance === null && (action.kind === "IndexPlace" || action.place !== null || action.index !== "Dynamic")) {
        throw new Error("Invalid deferred module read");
    }
    const base = instance === null ? source.type : instance.type(types, source.type);
    const value = within(syntax, builder, types, facts, node, types.extent(base), action.index, reports);
    if (value === null) return false;
    if (value === "Dynamic" || action.index !== "Dynamic") return true;
    if (instance === null) action.index = value;
    else instance.recordIndex(node, value);
    return true;
}

export function selectIndex(syntax: Syntax, bindings: Bindings, owner: DeclarationId, headers: Headers, node: NodeId,
    builder: BodyBuilder, locals: mut<LocalFlow>, destination: "Write" | "Update" | null, owned: boolean,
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
    let index: uint32 | "Dynamic" | "Bounded" | null;
    if (domain === "Fin" && types.extent(input.type).index() === extent.index()) index = "Bounded";
    else if (domain === "UInt32" || domain === "Never") {
        index = within(syntax, builder, types, locals.constants(), node, extent, "Dynamic", reports);
        if (index === null) return null;
    } else {
        reports.report(Finding.mismatch("INDEX02", syntax.span(subscript), syntax.span(base), "UInt32", domain));
        return null;
    }
    const element = types.argument(array.type, 0);
    const writes = locals.writes;
    const root = writes.projectionBase(syntax, bindings.definition(owner), types, receiver, array);
    const place = root === null ? null : writes.places().element(root, index, element);
    const view = place === null || destination === "Write" ? element : writes.view(place);
    if (builder.preparation.trial()) return new IndexSelection("IndexRead", view, element, place, index);
    if (destination !== null) {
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
    return new IndexSelection(destination !== null ? "IndexPlace" : owned ? "IndexCopy" : "IndexRead",
        view, element, place, index);
}
