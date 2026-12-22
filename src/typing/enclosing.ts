import { PairIndex } from "../base/pair-index.js";
import { spelling } from "../names/declaration.js";
import { LocalValue, ParameterValue } from "../names/symbol.js";
import { Error, is, move, type mut, type uint32 } from "../platform/core.js";
import { Parameter } from "../syntax/declaration.js";
import { Arrow } from "../syntax/expression.js";
import type { NodeId } from "../syntax/node.js";
import type { TypeId } from "../types/type-rows.js";
import { TypedRows } from "./body.js";
import { onlyReads, startReader } from "./callables.js";
import type { Context } from "./context.js";
import { Local, type LocalId, Outside } from "./locals.js";

function parameters(context: Context, rows: mut<TypedRows>, node: NodeId, type: TypeId): void {
    const syntax = context.bindings.syntax();
    const data = syntax.production(node);
    if (!is<Arrow>(data)) throw new Error("Expected an arrow");
    for (let slot: uint32 = 0; slot < data.parameters.count; slot += 1) {
        const site = syntax.child(node, data.parameters.first + slot);
        const parameter = syntax.production(site);
        if (!is<Parameter>(parameter)) throw new Error("Expected arrow parameter");
        const input = context.headers.types().input(type, slot);
        const name = spelling(syntax, parameter.name.of(site));
        rows.locals.parameter(site, new Local(site, name, input.type, input.access, !input.access.read()));
    }
}

// The declared type and access hold inside. What a test outside has shown does not, because the arrow can run later.
function enclose(outer: TypedRows, rows: mut<TypedRows>, value: LocalValue | ParameterValue | null, source: LocalId): LocalId {
    const local = outer.locals.at(source);
    const id = rows.locals.enclose(value, local, new Outside(source, outer.locals.isParameter(source)));
    if (!local.mutable) rows.known.enclose(id, outer.known.local(outer.expressions, source), outer.known.localBody(outer.expressions, source));
    return id;
}

// `inner` is the context of the arrow, `outer` the rows around it.
export function openArrow(context: Context, outer: TypedRows, inner: mut<Context>, node: NodeId, type: TypeId): TypedRows {
    let rows = new TypedRows();
    parameters(context, rows, node, type);
    const self = outer.locals.self();
    if (self !== null) enclose(outer, rows, null, self);
    let seen = new PairIndex();
    const bindings = context.bindings;
    for (let position: uint32 = 0; position < bindings.captureCount(node); position += 1) {
        const use = bindings.capture(node, position);
        if (seen.insert(use.root.position, 0, 0) !== null) continue;
        const value = bindings.value(use.occurrence);
        if (!is<LocalValue>(value) && !is<ParameterValue>(value)) throw new Error("Expected a captured local");
        const source = outer.locals.resolve(value);
        if (source !== null) {
            const id = enclose(outer, rows, value, source);
            if (onlyReads(context, outer, source)) startReader(inner, rows, id);
        } else if (is<LocalValue>(value) && outer.locals.refused(value)) rows.locals.refuse(value.site);
    }
    return move(rows);
}
