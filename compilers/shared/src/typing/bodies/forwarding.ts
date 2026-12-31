// The body of a method of a library that supplies an interface: it calls the operation with its own inputs.
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import { Application } from "../../signatures/headers/specialize.js";
import type { Span } from "../../source/span.js";
import { Routine } from "../../syntax/nodes/declaration.js";
import { noArguments, type TypeRow } from "../../types/rows/type-rows.js";
import { BodyEnd, BodyResult, TypedBody, TypedRows } from "../rows/body.js";
import { bindInputs } from "../inputs/construction.js";
import type { Context } from "../context/context.js";
import { Read, Transfer, type TypedExpression } from "../rows/expressions.js";
import { expressionBody } from "./fragment.js";
import type { Local } from "../rows/locals.js";
import { Return } from "../rows/statements.js";
import { declaredOwner, Selected } from "../rows/targets.js";

// The operation with the type parameters of its declaration as arguments.
function itself(context: mut<Context>, site: Span, reports: mut<Reports>): Selected | null {
    const id = context.declaration;
    const header = context.headers.at(id);
    if (!is<CallableHeader>(header) || header.external === null) {
        throw new Error("Expected an external operation");
    }
    const owner = declaredOwner(context.bindings, context.headers, id);
    let inputs = new IdList<TypeRow>();
    for (let slot: uint32 = 0; slot < context.bindings.typeCount(id); slot += 1) {
        let types = context.headers.editTypes();
        inputs.append(types.parameter(id, slot));
    }
    if (inputs.count() === 0) {
        return new Selected(id, owner, noArguments, header, null);
    }
    const application = new Application(id, owner).bind(context.headers, inputs, site, reports);
    return application === null ? null : new Selected(id, owner, application.actuals(), header, null);
}

export function forwarded(context: mut<Context>, reports: mut<Reports>): TypedBody | null {
    const name = context.bindings.nameNode(context.declaration);
    const data = context.bindings.syntax().production(context.bindings.definition(context.declaration));
    if (!is<Routine>(data)) {
        throw new Error("Expected a method of a library");
    }
    const site = context.bindings.syntax().span(name);
    const target = itself(context, site, reports);
    if (target === null) {
        return null;
    }
    let rows = new TypedRows();
    const output = bindInputs(context, data, rows);
    if (!is<BodyResult>(output)) {
        throw new Error("Expected the result of an external operation");
    }
    let inputs = new IdList<TypedExpression>();
    for (let position: uint32 = 0; position < rows.locals.parameterCount(); position += 1) {
        const id = new Id<Local>(position);
        const local: Local = rows.locals.at(id);
        const read = rows.expression(local.site, local.type, new Read(id));
        inputs.append(local.content.owned() ? rows.expression(local.site, local.type, new Transfer(read, true)) : read);
    }
    const call = rows.call(target, null, inputs, null, false);
    const value = rows.expression(name, output.type, move(call));
    const exit = rows.statement(name, new Return(value));
    const root = expressionBody(rows, name, exit);
    return new TypedBody(move(rows), root, output, null, new BodyEnd(false, null, null));
}
