import { IdList } from "../../base/identity/list.js";
import { Id } from "../../base/identity/id.js";
import { issueRESULT01, issueSUSPEND01 } from "../../diagnostics/codes.js";
import { Unavailable } from "../../diagnostics/detail.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId, nameId, spelling } from "../../names/declarations/declaration.js";
import { bodyOf } from "../../names/bindings/locals.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import { Routine } from "../../syntax/nodes/declaration.js";
import { routineMethod, routineRequirement, routineStaticMethod } from "../../syntax/tokens/declaration-roles.js";
import { Arrow } from "../../syntax/nodes/expression.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import { suspensionOf } from "../../syntax/nodes/production.js";
import { Return } from "../../syntax/nodes/statement.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { kindTask } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import { CallableOrigins, inferredBinding } from "../inputs/origins.js";
import { wantedResult } from "../inputs/type-syntax.js";

const generator = "A generator writes its result.";
const requirement = "A requirement of an interface writes its result.";
const bodiless = "A function without a body writes its result.";
const several = "Each of several declarations with one name writes its result.";
const operator = "An operator writes its result.";
const method = "A public method writes its result.";
const exported = "An exported function writes its result.";
const lent = "A result that is a loan, or can hold one from more than one input, is written with its origin.";
const circular = "The result depends on itself. One function in the circle has to write its result.";

// The expression of a `return` that counts, with its type.
export class ReturnSource implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly node: NodeId;

    constructor(type: TypeId, node: NodeId) {
        this.type = type;
        this.node = node;
    }
}

// Why the result of this function has to be written. Null if its body decides.
function reasonFor(bindings: Bindings, id: DeclarationId, data: Routine): string | null {
    const role = data.modifiers.role;
    const suspension = data.modifiers.suspension;
    if (suspension !== null && suspension.yields()) {
        return generator;
    }
    if (role.same(routineRequirement)) {
        return requirement;
    }
    if (data.body === null) {
        return bodiless;
    }
    if (bindings.operatorMethod(id) !== null) {
        return operator;
    }
    const member = bindings.parent(id) !== null;
    const family = member ? bindings.siblings(id) : bindings.family(nameId(bindings.syntax(), bindings.nameNode(id)));
    if (family !== null && family.count() > 1) {
        return several;
    }
    if ((role.same(routineMethod) || role.same(routineStaticMethod)) && !data.modifiers.restricted) {
        return method;
    }
    return !member && bindings.exportsFunction(id) ? exported : null;
}

// The finding for a function whose result depends on itself, with the uses that lead around the circle.
export function circularResult(
    bindings: Bindings,
    id: DeclarationId,
    sites: List<Span>,
    reports: mut<Reports>,
): boolean {
    const syntax = bindings.syntax();
    const name = bindings.nameNode(id);
    let rest = createList<Span>();
    for (let i: uint32 = 1; i < rowCount(sites); i += 1) {
        appendRow(rest, rowAt(sites, i));
    }
    const detail = new Unavailable(issueRESULT01.diagnostic, spelling(syntax, name), circular);
    return reports.report(Finding.explained(detail, syntax.span(name), rowAt(sites, 0), move(rest)));
}

// The finding at the name of a function whose result has to be written. An arrow has no name, so it stands at the whole arrow.
function demand(syntax: Syntax, name: NodeId, reason: string, reports: mut<Reports>): boolean {
    const called = is<Arrow>(syntax.production(name)) ? "=>" : spelling(syntax, name);
    return reports.report(Finding.unavailable(issueRESULT01, syntax.span(name), called, reason));
}

export function demandResult(bindings: Bindings, id: DeclarationId, reason: string, reports: mut<Reports>): boolean {
    return demand(bindings.syntax(), bindings.nameNode(id), reason, reports);
}

// Whether the body can decide the result. Otherwise there is a finding.
export function inferable(bindings: Bindings, id: DeclarationId, data: Routine, reports: mut<Reports>): boolean {
    const reason = reasonFor(bindings, id, data);
    if (reason !== null) {
        demandResult(bindings, id, reason, reports);
    }
    return reason === null;
}

// Whether a `return` of the function itself has an expression. Without one the result is `void`, and no type has to be known.
function givesValue(syntax: Syntax, definition: NodeId): boolean {
    const body = bodyOf(syntax, definition);
    if (body === null) {
        return false;
    }
    const end = syntax.subtreeEnd(body);
    let position = body.position;
    while (position < end) {
        const node = new Id<Node>(position);
        const data = syntax.production(node);
        if (is<Return>(data) && data.value !== null) {
            return true;
        }
        position = is<Arrow>(data) ? syntax.subtreeEnd(node) : position + 1;
    }
    return false;
}

// Whether the types of its `return` expressions give the result of a function.
export function inferred(syntax: Syntax, definition: NodeId): boolean {
    const data = syntax.production(definition);
    return is<Routine>(data) && data.result === null && givesValue(syntax, definition);
}

// What a caller gets if the body gives this type. An `async` function gives a task of it.
export function outcome(syntax: Syntax, signature: NodeId, result: TypeId, types: mut<Types>): TypeId {
    if (suspensionOf(syntax.production(signature)) === null) {
        return result;
    }
    let inner = new IdList<TypeRow>();
    inner.append(result);
    return types.library(kindTask, inner);
}

// The type of a function or an arrow whose body gives the result. Null after a finding.
export function inferredSignature(
    bindings: Bindings,
    origins: CallableOrigins,
    types: mut<Types>,
    reports: mut<Reports>,
): TypeId | null {
    const syntax = bindings.syntax();
    const before = reports.findingCount();
    const binding = inferredBinding(bindings, types, origins, reports);
    const suspension = suspensionOf(syntax.production(origins.signature));
    if (binding !== null && (suspension === null || binding.same(types.ownedBinding()))) {
        return types.callable(origins.parameters, origins.result, binding);
    }
    if (reports.stopped() || reports.findingCount() !== before) {
        return null;
    }
    const name = origins.annotation(syntax);
    if (binding === null || suspension === null) {
        demand(syntax, name, lent, reports);
    } else {
        reports.report(Finding.hinted(issueSUSPEND01, syntax.span(name), suspension.word, wantedResult(suspension)));
    }
    return null;
}
