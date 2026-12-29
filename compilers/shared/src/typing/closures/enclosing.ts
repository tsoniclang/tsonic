import type { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { spelling } from "../../names/declarations/declaration.js";
import { hasParts } from "../../names/declarations/destructuring.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { LocalValue, ParameterValue } from "../../names/declarations/symbol.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import { Parameter } from "../../syntax/nodes/declaration.js";
import { Arrow } from "../../syntax/nodes/expression.js";
import { Literal } from "../../syntax/tokens/leaves.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { ParameterList } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import { TypedRows } from "../rows/body.js";
import { onlyReads } from "./callables.js";
import type { Context } from "../context/context.js";
import type { Value } from "../rows/known.js";
import { Local, type LocalId, Outside } from "../rows/locals.js";

function parameters(context: Context, rows: mut<TypedRows>, node: NodeId, inputs: ParameterList): void {
    const syntax = context.bindings.syntax();
    const data = syntax.production(node);
    if (!is<Arrow>(data)) {
        throw new Error("Expected an arrow");
    }
    for (let slot: uint32 = 0; slot < data.parameters.count; slot += 1) {
        const site = syntax.child(node, data.parameters.first + slot);
        const parameter = syntax.production(site);
        if (!is<Parameter>(parameter)) {
            throw new Error("Expected arrow parameter");
        }
        const access = inputs.access(slot);
        const written = parameter.name.of(site);
        const name = hasParts(syntax, written) ? null : spelling(syntax, written);
        rows.locals.parameter(site, new Local(site, name, inputs.types().at(slot), access, !access.read()));
    }
    for (let slot = data.parameters.count; slot < inputs.types().count(); slot += 1) {
        const access = inputs.access(slot);
        rows.locals.omit(new Local(node, null, inputs.types().at(slot), access, false));
    }
}

// The declared type and access hold inside. What a test outside has shown does not, because the arrow can run later.
function enclose(
    outer: TypedRows,
    rows: mut<TypedRows>,
    value: LocalValue | ParameterValue | null,
    source: LocalId,
): LocalId {
    const local = outer.locals.at(source);
    const id = rows.locals.enclose(value, local, new Outside(source, outer.locals.isParameter(source)));
    if (!local.mutable) {
        rows.known.enclose(
            id,
            outer.known.local(outer.expressions, source),
            outer.known.localBody(outer.expressions, source),
            outer.known.standing(outer.locals, source),
        );
    }
    return id;
}

// `context` and `outer` belong to the body around the arrow. `readers` gets the functions from outside that only read.
export function openArrow(
    context: Context,
    outer: TypedRows,
    node: NodeId,
    inputs: ParameterList,
    readers: mut<IdList<Local>>,
): TypedRows {
    let rows = new TypedRows();
    parameters(context, rows, node, inputs);
    const self = outer.locals.self();
    if (self !== null) {
        enclose(outer, rows, null, self);
    }
    let seen = new PairIndex();
    const bindings: borrow<Bindings> = context.bindings;
    for (let position: uint32 = 0; position < bindings.captureCount(node); position += 1) {
        const use = bindings.capture(node, position);
        // `this` is there already.
        if (is<Literal>(bindings.syntax().production(use.occurrence))) {
            continue;
        }
        if (seen.insert(use.root.position, 0, 0) !== null) {
            continue;
        }
        const value = bindings.value(use.occurrence);
        if (!is<LocalValue>(value) && !is<ParameterValue>(value)) {
            throw new Error("Expected a captured local");
        }
        const source = outer.locals.resolve(value);
        if (source !== null) {
            const id = enclose(outer, rows, value, source);
            if (onlyReads(context, outer, source)) {
                readers.append(id);
            }
        } else if (is<LocalValue>(value) && outer.locals.refused(value)) {
            rows.locals.refuse(value.site);
        }
    }
    return move(rows);
}

function knownStep(context: mut<Context>, from: uint32, value: Value): uint32 {
    if (value === null) {
        return context.trials.step(from, 0);
    }
    if (is<Scalar>(value)) {
        const constant = context.headers.editTypes().constant(value);
        const scalar = context.trials.step(from, 1);
        return context.trials.step(scalar, constant.position);
    }
    const text = context.trials.text(value);
    const known = context.trials.step(from, 2);
    return context.trials.step(known, text);
}

// The path of an arrow through its names from outside, with their types and known values. Null if one is refused.
export function outerPath(context: mut<Context>, rows: TypedRows, arrow: NodeId): uint32 | null {
    let end = context.trials.step(0, arrow.position);
    for (let i: uint32 = 0; i < context.bindings.captureCount(arrow); i += 1) {
        const use = context.bindings.capture(arrow, i);
        // `this` has one type in a function.
        if (is<Literal>(context.bindings.syntax().production(use.occurrence))) {
            continue;
        }
        const name = context.bindings.value(use.occurrence);
        if (!is<LocalValue>(name) && !is<ParameterValue>(name)) {
            throw new Error("Expected a captured local");
        }
        const local = rows.locals.resolve(name);
        if (local === null) {
            return null;
        }
        end = context.trials.step(end, rows.locals.at(local).type.position);
        end = knownStep(context, end, rows.known.local(rows.expressions, local));
    }
    return end;
}
