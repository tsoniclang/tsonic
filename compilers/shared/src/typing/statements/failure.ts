import type { Reports } from "../../diagnostics/reports.js";
import { spelling } from "../../names/declarations/declaration.js";
import { Error, is, type mut } from "../../platform/core.js";
import { ruleOf } from "../../signatures/inputs/categories.js";
import { kindNominal } from "../../types/domains/domains.js";
import { Parameter } from "../../syntax/nodes/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Evaluation } from "../../syntax/nodes/statement.js";
import { ownedPassing, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { errorType } from "../branches/errors.js";
import { ErrorValue, type TypedExpression } from "../rows/expressions.js";
import { Destination } from "../places/findings.js";
import { Local, type LocalId } from "../rows/locals.js";
import { Request } from "../choices/operands.js";
import { checkExpression } from "../expressions/spine.js";
import { Throw } from "../rows/statements.js";
import { Grant } from "../places/transfers.js";

function nativeError(context: Context, type: TypeId): boolean {
    const types = context.headers.types();
    if (!types.kind(type).same(kindNominal) || types.open(type)) {
        return false;
    }
    const rule = ruleOf(context.bindings, types.nominalOwner(type));
    return rule !== null && rule.nativeError;
}

export function thrown(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    data: Evaluation,
    reports: mut<Reports>,
): Throw | null {
    const type = errorType(context);
    const source = data.expression.of(node);
    const id = checkExpression(context, rows, new Request(source, type, false), reports);
    if (id === null) {
        return null;
    }
    const value: TypedExpression = rows.expressions.at(id);
    if (nativeError(context, value.type)) {
        if (!Grant.binding(ownedPassing, value.type).accepts(context, rows, value, reports)) {
            return null;
        }
        return new Throw(rows.expression(node, type, new ErrorValue(id, true)));
    }
    if (Grant.binding(ownedPassing, type).accepts(context, rows, value, reports)) {
        Destination.value(type, node).fits(context, rows, source, value, reports);
    }
    return new Throw(id);
}

// The name in `catch (name)`. The handler owns the error.
export function errorName(context: Context, rows: mut<TypedRows>, site: NodeId, type: TypeId): LocalId {
    const syntax = context.bindings.syntax();
    const data = syntax.production(site);
    if (!is<Parameter>(data)) {
        throw new Error("Expected the name of an error");
    }
    const name = data.name.of(site);
    return rows.locals.declare(site, new Local(name, spelling(syntax, name), type, ownedPassing, true));
}
