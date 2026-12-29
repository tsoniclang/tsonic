import { issueFIELD01, issueFIELD03 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { spelling } from "../../names/declarations/declaration.js";
import { hasParts } from "../../names/declarations/destructuring.js";
import { moduleReceiver, parameters } from "../../names/bindings/inputs.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { Error, is, type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { CallableHeader, ClassHeader } from "../../signatures/types/publication.js";
import { type ComputedFunction, Constructor, Parameter, Routine } from "../../syntax/nodes/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { externalClass } from "../../syntax/nodes/production.js";
import { ownedPassing, PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import { BodyResult, type TypedRows } from "../rows/body.js";
import type { Context, Output } from "../context/context.js";
import { Building, type ExpressionId, Read } from "../rows/expressions.js";
import { Local } from "../rows/locals.js";

export function checkConstructors(bindings: Bindings, headers: Headers, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    const before = reports.findingCount();
    for (let i: uint32 = 0; i < bindings.count(); i += 1) {
        const owner = bindings.declarationAt(i);
        const header = headers.at(owner);
        if (!is<ClassHeader>(header) || header.fields === 0 || bindings.initializer(owner) !== null) {
            continue;
        }
        // The platform fills the fields of its values.
        const data = syntax.production(bindings.definition(owner));
        if (header.rule !== null || externalClass(data)) {
            continue;
        }
        const name = syntax.span(bindings.nameNode(owner));
        for (let slot: uint32 = 0; slot < header.fields; slot += 1) {
            const field = bindings.fieldAt(owner, slot);
            if (!reports.report(Finding.plain(issueFIELD01, name, syntax.span(bindings.nameNode(field))))) {
                return false;
            }
        }
    }
    return reports.findingCount() === before;
}

export function enclosingType(context: Context): TypeId {
    const owner = context.bindings.parent(context.declaration);
    const header = owner === null ? null : context.headers.at(owner);
    if (!is<ClassHeader>(header)) {
        throw new Error("Missing enclosing class");
    }
    return header.type;
}

export function bindInputs(
    context: Context,
    data: Routine | Constructor | ComputedFunction,
    rows: mut<TypedRows>,
): Output {
    const syntax = context.bindings.syntax();
    const definition = context.bindings.definition(context.declaration);
    const receiver = context.headers.receiverAccess(context.declaration);
    if (is<Routine>(data) && receiver !== null) {
        const written = data.parameters.receiver;
        const owner = context.bindings.parent(context.declaration);
        if (owner === null) {
            throw new Error("Method without a class");
        }
        const site = written === null ? context.bindings.nameNode(owner) : written.of(definition);
        const type = written === null ? enclosingType(context) : context.headers.typeAt(site);
        if (type === null) {
            throw new Error("Missing receiver type");
        }
        rows.locals.receiver(new Local(site, "this", type, receiver, !receiver.read()));
    }
    const types = context.headers.types();
    const inputs = parameters(syntax, definition);
    if (inputs === null) {
        throw new Error("Missing inputs");
    }
    let position: uint32 = 0;
    for (let i: uint32 = 0; i < inputs.count; i += 1) {
        const site = syntax.child(definition, inputs.first + i);
        const parameter = syntax.production(site);
        if (!is<Parameter>(parameter)) {
            throw new Error("Missing parameter");
        }
        // An `ast` parameter is no value of the function that runs.
        if (context.bindings.quoted(site)) {
            continue;
        }
        const input = context.headers.parameter(context.declaration, position);
        position += 1;
        const written = parameter.name.of(site);
        const name = hasParts(syntax, written) ? null : spelling(syntax, written);
        const local = new Local(site, name, input.type, input.access, !input.access.read());
        if (i === 0 && moduleReceiver(syntax, definition)) {
            rows.locals.moduleReceiver(local);
        } else {
            rows.locals.input(local);
        }
    }
    if (is<Constructor>(data)) {
        return new BodyResult(enclosingType(context), ownedPassing, true);
    }
    const result = context.result;
    if (result === null) {
        return ownedPassing;
    }
    const header = context.headers.at(context.declaration);
    if (!is<CallableHeader>(header)) {
        throw new Error("Missing callable signature");
    }
    const mode = types.resultBinding(header.signature).access;
    return new BodyResult(result, new PassingMode(mode), false);
}

export function receiver(
    context: Context,
    rows: mut<TypedRows>,
    node: NodeId,
    reports: mut<Reports>,
): ExpressionId | null {
    const local = rows.locals.self();
    if (local !== null) {
        const type = rows.locals.at(local).type;
        return rows.expression(node, type, new Read(local));
    }
    const syntax = context.bindings.syntax();
    // An object under construction cannot be captured.
    if (
        context.arrow === null &&
        is<Constructor>(syntax.production(context.bindings.definition(context.declaration)))
    ) {
        return rows.expression(node, enclosingType(context), new Building());
    }
    reports.report(Finding.plain(issueFIELD03, syntax.span(node), null));
    return null;
}
