import type { Reports } from "../diagnostics/reports.js";
import { spelling } from "../names/declaration.js";
import { Error, is, type mut } from "../platform/core.js";
import { Parameter } from "../syntax/declaration.js";
import type { NodeId } from "../syntax/node.js";
import type { Evaluation } from "../syntax/statement.js";
import { ownedPassing, type TypeId } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import type { Context } from "./context.js";
import { errorType } from "./errors.js";
import type { TypedExpression } from "./expressions.js";
import { Destination } from "./findings.js";
import { Local, type LocalId } from "./locals.js";
import { Request } from "./operands.js";
import { checkExpression } from "./spine.js";
import { Throw } from "./statements.js";
import { Grant } from "./transfers.js";

export function thrown(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, data: Evaluation,
    reports: mut<Reports>): Throw | null {
    const type = errorType(context);
    const source = data.expression.of(node);
    const id = checkExpression(context, rows, new Request(source, type, false,false), reports);
    if (id === null) return null;
    const value: TypedExpression = rows.expressions.at(id);
    if (Grant.binding(ownedPassing, type).accepts(context, rows, value, reports)) {
        Destination.value(type, node).fits(context, rows, source, value, reports);
    }
    return new Throw(id);
}

// The name in `catch (name)`. The handler owns the error.
export function errorName(context: Context, rows: mut<TypedRows>, site: NodeId, type: TypeId): LocalId {
    const syntax = context.bindings.syntax();
    const data = syntax.production(site);
    if (!is<Parameter>(data)) throw new Error("Expected the name of an error");
    const name = data.name.of(site);
    return rows.locals.declare(site, new Local(name, spelling(syntax, name), type, ownedPassing, true));
}
