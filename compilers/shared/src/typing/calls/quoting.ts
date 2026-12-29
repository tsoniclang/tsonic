import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { issueAST03, issueAST04 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import { hasParts } from "../../names/declarations/destructuring.js";
import { parameters } from "../../names/bindings/inputs.js";
import { ungroup } from "../../names/modules/resolution.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import { Application } from "../../signatures/headers/specialize.js";
import { Arrow } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Block } from "../../syntax/nodes/statement.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type Quotation, Quotes } from "../../types/formation/quotations.js";
import { accepts } from "../../types/relations/relations.js";
import type { TypeRow } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { PartialCall } from "../inputs/callee.js";
import { DeclaredCall, type Invocation, OpenCall, type Selection } from "./calls.js";
import { ArrowSite } from "../closures/captures.js";
import type { Context } from "../context/context.js";
import { Destination } from "../places/findings.js";
import { Overloads } from "../inference/overloads.js";
import { CheckedArrow, outsideName, quotation } from "../values/quotations.js";
import type { Selected } from "../rows/targets.js";

const oneArrow = "Write an arrow with one expression here, as in u => u.age >= 18.";
const noParts = "An AST has inputs and no patterns. Give the input one name.";

export function quotedNode(bindings: Bindings, id: DeclarationId, index: uint32): NodeId {
    const definition = bindings.definition(id);
    const list = parameters(bindings.syntax(), definition);
    if (list === null) {
        throw new Error("Expected a function");
    }
    return bindings.syntax().child(definition, list.first + bindings.quotedSlot(id, index));
}

// An arrow in itself, and not one in `move(…)`.
function arrowAt(syntax: Syntax, node: NodeId): Arrow | null {
    const data = syntax.production(ungroup(syntax, node));
    return is<Arrow>(data) ? data : null;
}

// The functions of the group that can take as many arguments as the call has.
function counted(context: Context, rows: TypedRows, call: Invocation, group: Overloads): IdList<Declaration> {
    const bindings: borrow<Bindings> = context.bindings;
    let result = new IdList<Declaration>();
    for (let i: uint32 = 0; i < group.count(); i += 1) {
        const id = group.choice(bindings, rows, i).declaration;
        if (call.miscounted(bindings, id) === null) {
            result.append(id);
        }
    }
    return move(result);
}

// Where some functions have an `ast` parameter and others a value, an arrow is for the first ones. No type is looked at.
function among(context: Context, rows: TypedRows, call: Invocation, group: Overloads): DeclarationId | null {
    const bindings: borrow<Bindings> = context.bindings;
    let rest = counted(context, rows, call, group);
    for (let slot: uint32 = 0; slot < call.inputs.count; slot += 1) {
        let quoted = new IdList<Declaration>();
        let others = new IdList<Declaration>();
        for (let i: uint32 = 0; i < rest.count(); i += 1) {
            const id = rest.at(i);
            if (bindings.quotedCount(id) !== 0 && bindings.signedSlot(id, slot) === null) {
                quoted.append(id);
            } else {
                others.append(id);
            }
        }
        if (quoted.count() === 0 || others.count() === 0) {
            continue;
        }
        const arrow = arrowAt(bindings.syntax(), call.written(bindings.syntax(), slot)) !== null;
        rest = arrow ? move(quoted) : move(others);
    }
    return rest.count() === 0 ? null : rest.at(0);
}

// The call when it is known which arguments are for `ast` parameters. Null after a finding.
export function quoting(
    context: Context,
    rows: TypedRows,
    call: Invocation,
    target: Selection,
    reports: mut<Reports>,
): Invocation | null {
    const bindings: borrow<Bindings> = context.bindings;
    if (bindings.quotesNothing()) {
        return call;
    }
    let id: DeclarationId | null = null;
    if (is<Overloads>(target)) {
        id = among(context, rows, call, target);
    } else if (is<DeclaredCall>(target)) {
        id = target.target.declaration;
    } else if (is<OpenCall>(target)) {
        id = target.declaration;
    } else if (is<PartialCall>(target)) {
        id = target.callee.declaration;
    }
    if (id === null || bindings.quotedCount(id) === 0) {
        return call;
    }
    const syntax = bindings.syntax();
    const result = call.quoting(bindings, id);
    let sound = true;
    for (let index: uint32 = 0; index < result.quoted; index += 1) {
        const node = result.quotedArgument(bindings, index);
        const arrow = arrowAt(syntax, node);
        if (
            arrow !== null &&
            arrow.suspension === null &&
            !is<Block>(syntax.production(arrow.body.of(ungroup(syntax, node))))
        ) {
            continue;
        }
        reports.report(
            Finding.hinted(issueAST03, syntax.span(node), syntax.span(quotedNode(bindings, id, index)), oneArrow),
        );
        sound = false;
    }
    return sound ? result : null;
}

// The function type of an `ast` parameter for this use of its function.
export function quotedInput(
    context: mut<Context>,
    target: Selected,
    index: uint32,
    call: NodeId,
    reports: mut<Reports>,
): Destination | null {
    const node = quotedNode(context.bindings, target.declaration, index);
    const type = context.headers.typeAt(node);
    if (type === null) {
        throw new Error("Missing type of a parameter");
    }
    const site = context.bindings.syntax().span(call);
    let actuals = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < target.actuals.count; i += 1) {
        actuals.append(context.headers.types().argument(target.actuals, i));
    }
    const scope = new Application(target.declaration, target.owner).bind(context.headers, actuals, site, reports);
    const input = scope === null ? null : scope.project(context.headers, type, site, reports);
    return input === null ? null : Destination.parameter(input, node);
}

// Whether the arrow knows only its own inputs, and each of them has one name.
function alone(context: Context, arrow: NodeId, reports: mut<Reports>): boolean {
    const syntax = context.bindings.syntax();
    const names = context.bindings.captureCount(arrow);
    for (let i: uint32 = 0; i < names; i += 1) {
        reports.report(
            Finding.hinted(issueAST04, syntax.span(context.bindings.capture(arrow, i).occurrence), null, outsideName),
        );
    }
    let single = names === 0;
    const list = parameters(syntax, arrow);
    if (list === null) {
        throw new Error("Expected an arrow");
    }
    for (let i: uint32 = 0; i < list.count; i += 1) {
        const name = syntax.child(syntax.child(arrow, list.first + i), 0);
        if (!hasParts(syntax, name)) {
            continue;
        }
        reports.report(Finding.hinted(issueAST04, syntax.span(name), null, noParts));
        single = false;
    }
    return single;
}

function checkedArrow(
    context: mut<Context>,
    rows: mut<TypedRows>,
    site: ArrowSite,
    input: Destination,
    reports: mut<Reports>,
): CheckedArrow | null {
    const own = site.expect(context, rows, input.type, reports);
    const body = own === null ? null : site.checked(context, rows, own, reports);
    const type = own === null || body === null ? null : site.typeOf(context, own, body, reports);
    if (body === null || type === null) {
        return null;
    }
    if (accepts(context.headers.types(), input.type, type, reports, context.bindings.syntax().span(site.node))) {
        return new CheckedArrow(type, move(body));
    }
    if (!reports.stopped()) {
        input.reject(context, site.node, type, reports);
    }
    return null;
}

// Checks the arrows against the types of the `ast` parameters and writes their rows. Null after a finding.
export function takeQuotes(
    context: mut<Context>,
    rows: mut<TypedRows>,
    target: Selected,
    call: Invocation,
    reports: mut<Reports>,
): Quotes | null {
    const first = rows.quotations.count();
    let sound = true;
    for (let index: uint32 = 0; index < call.quoted && !reports.stopped(); index += 1) {
        const input = quotedInput(context, target, index, call.call, reports);
        const node = call.quotedArgument(context.bindings, index);
        const arrow = ungroup(context.bindings.syntax(), node);
        const own =
            input === null || !alone(context, arrow, reports)
                ? null
                : checkedArrow(context, rows, new ArrowSite(arrow, node, false), input, reports);
        if (own === null || quotation(context, own, arrow, rows.quotations, reports) === null) {
            sound = false;
        }
    }
    if (!sound || reports.stopped()) {
        return null;
    }
    const start = new Id<Quotation>(first);
    return new Quotes(rows.quotations.at(start).place, start, call.quoted);
}
