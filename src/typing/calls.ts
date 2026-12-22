import { issueCALL01, issueCALL02, issueLOCAL01, issueSIG03 } from "../diagnostics/codes.js";
import { chargeCandidate } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { CoreDeclaration } from "../names/core.js";
import type { DeclarationId } from "../names/declaration.js";
import { parameters, typeParameterCount } from "../names/inputs.js";
import { Family, LocalValue, ParameterValue } from "../names/symbol.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { CallableHeader } from "../signatures/publication.js";
import { type Call, Unary } from "../syntax/expression.js";
import type { NodeId } from "../syntax/node.js";
import { unaryGroupedExpression } from "../syntax/operation-roles.js";
import { Identifier } from "../syntax/production.js";
import type { Syntax } from "../syntax/tree.js";
import { scalarDomain } from "../types/domains.js";
import { typeName } from "../types/type-names.js";
import type { TypeId } from "../types/type-rows.js";
import { type Context, unwritten } from "./context.js";
import { ScalarCall } from "./conversions.js";
import { Destination } from "./findings.js";
import type { TypedRows } from "./body.js";
import type { ExpressionId } from "./expressions.js";
import { fitNumber, type WrittenNumber } from "./literals.js";
import type { Locals } from "./locals.js";

export class DeclaredCall implements ImplicitlyCopyable {
    readonly target: DeclarationId;
    readonly signature: TypeId;

    constructor(target: DeclarationId, signature: TypeId) {
        this.target = target;
        this.signature = signature;
    }

    input(context: Context, position: uint32): Destination {
        const syntax = context.bindings.syntax();
        const definition = context.bindings.definition(this.target);
        const inputs = parameters(syntax, definition);
        if (inputs === null) throw new Error("Missing parameters for selected function");
        const parameter = syntax.child(definition, inputs.first + position);
        return Destination.parameter(context.headers.types().parameterType(this.signature, position), parameter);
    }
}

export class CheckedCall implements ImplicitlyCopyable {
    constructor() {}
}

export type Selection = DeclaredCall | ScalarCall | CheckedCall;

export function ungroup(syntax: Syntax, site: NodeId): NodeId {
    let node = site;
    while (true) {
        const data = syntax.production(node);
        if (!is<Unary>(data) || !data.operator.same(unaryGroupedExpression)) return node;
        node = data.operand.of(node);
    }
}

export class Invocation implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly call: Call;
    readonly checked: boolean;

    constructor(node: NodeId, call: Call, checked: boolean) {
        this.node = node;
        this.call = call;
        this.checked = checked;
    }

    argument(syntax: Syntax, position: uint32): NodeId {
        return syntax.child(this.node, this.call.inputs.first + position);
    }

    private arity(syntax: Syntax, site: NodeId, expected: uint32, reports: mut<Reports>): boolean {
        const count = this.call.inputs.count;
        if (count !== expected) {
            reports.report(Finding.difference(issueCALL02, syntax.span(this.node), syntax.span(site), expected, count));
            return false;
        }
        const supplied = this.call.typeArguments;
        if (supplied === null) return true;
        const list = supplied.of(this.node);
        reports.report(Finding.difference(issueSIG03, syntax.span(list), syntax.span(site), 0, syntax.childCount(list)));
        return false;
    }

    private declared(context: Context, family: Family, reports: mut<Reports>): DeclaredCall | null {
        const syntax = context.bindings.syntax();
        const definition = context.bindings.definition(family.first);
        if (family.count() !== 1 || typeParameterCount(syntax, definition) !== 0) return unwritten(this.node);
        const header = context.headers.at(family.first);
        if (!is<CallableHeader>(header)) throw new Error("Function has no callable header");
        if (header.external !== null) return unwritten(this.node);
        const width = context.headers.types().parameterCount(header.signature);
        if (!this.arity(syntax, context.bindings.nameNode(family.first), width, reports)) return null;
        return new DeclaredCall(family.first, header.signature);
    }

    select(context: Context, locals: Locals, reports: mut<Reports>): Selection | null {
        const syntax = context.bindings.syntax();
        if (!reports.admitWork(chargeCandidate, 1, syntax.span(this.node))) return null;
        const callee = this.call.callee.of(this.node);
        const name = ungroup(syntax, callee);
        if (!is<Identifier>(syntax.production(name))) return unwritten(name);
        const value = context.bindings.requireValue(name, reports);
        if (value === null) return null;
        if (is<Family>(value)) return this.declared(context, value, reports);
        if (is<CoreDeclaration>(value)) {
            if (!value.isScalar() && !value.isOverflowScope()) return unwritten(name);
            if (!this.arity(syntax, callee, 1, reports)) return null;
            if (value.isOverflowScope()) return new CheckedCall();
            return new ScalarCall(this.node, callee, scalarDomain(value), this.checked);
        }
        if (is<LocalValue>(value) || is<ParameterValue>(value)) {
            const local = locals.resolve(value);
            if (local === null) reports.report(Finding.plain(issueLOCAL01, syntax.span(name), null));
            else {
                const kind = context.headers.types().kind(locals.at(local).type);
                reports.report(Finding.difference(issueCALL01, syntax.span(callee), null, "Callable", typeName(kind)));
            }
            return null;
        }
        return unwritten(name);
    }
}

// A number offered to a parameter is tried in that parameter's domain. On a miss the call explains the failure.
export class LiteralInput implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly destination: Destination;
    readonly number: WrittenNumber;

    constructor(node: NodeId, destination: Destination, number: WrittenNumber) {
        this.node = node;
        this.destination = destination;
        this.number = number;
    }

    fit(context: Context, rows: mut<TypedRows>, reports: mut<Reports>): ExpressionId | null {
        const syntax = context.bindings.syntax();
        const types = context.headers.types();
        const mark = reports.beginTrial();
        const value = fitNumber(syntax, types, this.node, this.destination.type, reports);
        reports.discardTrial(mark);
        if (reports.stopped()) return null;
        if (value === null) {
            this.destination.rejectLiteral(context, this.node, this.number.floating, reports);
            return null;
        }
        return rows.expression(this.node, types.existingPrimitive(value.kind), value);
    }
}
