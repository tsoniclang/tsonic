import { issueBODY05, issueCALL01, issueCALL02, issueCALL05, issueSIG03 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { CoreDeclaration } from "../names/core.js";
import { type DeclarationId, spelling } from "../names/declaration.js";
import { parameters } from "../names/inputs.js";
import { libraryError, libraryFixedArray } from "../names/standard.js";
import { ClassValue, Family } from "../names/symbol.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { CallableHeader, ClassHeader } from "../signatures/publication.js";
import type { Child, Siblings } from "../syntax/children.js";
import { Routine } from "../syntax/declaration.js";
import { Call, Construct, Unary } from "../syntax/expression.js";
import type { NodeId } from "../syntax/node.js";
import { unaryGroupedExpression } from "../syntax/operation-roles.js";
import { Identifier } from "../syntax/production.js";
import type { Syntax } from "../syntax/tree.js";
import { scalarDomain } from "../types/domains.js";
import { typeName } from "../types/type-names.js";
import { type TypeId } from "../types/type-rows.js";
import { array, type Collection, factory } from "./arrays.js";
import type { TypedRows } from "./body.js";
import { FunctionValue, isFunction } from "./callables.js";
import { type Context, unwritten } from "./context.js";
import { ScalarCall } from "./conversions.js";
import { DefaultObject, type ExpressionId, Faulty } from "./expressions.js";
import { NewError } from "./errors.js";
import { Destination } from "./findings.js";
import { fitNumber, type WrittenNumber } from "./literals.js";
import { Pattern } from "./patterns.js";
import { Callee, constructed, PartialCall } from "./callee.js";
import { declaredOwner, type Selected } from "./targets.js";
import { Grant, Explicit } from "./transfers.js";

export class Receiver implements ImplicitlyCopyable {
    readonly id: ExpressionId;
    readonly type: TypeId;

    constructor(id: ExpressionId, type: TypeId) {
        this.id = id;
        this.type = type;
    }
}

export class DeclaredCall implements ImplicitlyCopyable {
    readonly target: Selected;
    readonly result: TypeId;
    readonly receiver: ExpressionId | null;

    constructor(target: Selected, result: TypeId, receiver: ExpressionId | null) {
        this.result = result;
        this.receiver = receiver;
        this.target = target;
    }

    private parameter(context: Context, position: uint32): NodeId {
        const syntax = context.bindings.syntax();
        const definition = context.bindings.definition(this.target.declaration);
        const inputs = parameters(syntax, definition);
        if (inputs === null) throw new Error("Missing parameters for selected function");
        return syntax.child(definition, inputs.first + position);
    }

    input(context: Context, position: uint32): Destination {
        return Destination.parameter(context.headers.types().parameterType(this.target.header.signature, position),
            this.parameter(context, position));
    }

    grant(context: Context, position: uint32): Grant {
        const input = context.headers.types().input(this.target.header.signature, position);
        return Grant.argument(input.access, input.type, this.parameter(context, position));
    }

    acceptsReceiver(context: Context, rows: TypedRows, reports: mut<Reports>): boolean {
        const receiver = this.receiver;
        if (receiver === null) return true;
        const definition = context.bindings.definition(this.target.declaration);
        const data = context.bindings.syntax().production(definition);
        const mode = this.target.header.receiver;
        if (!is<Routine>(data) || mode === null) throw new Error("Missing method receiver");
        const written = data.parameters.receiver;
        const site = written === null ? definition : written.of(definition);
        const value = rows.expressions.at(receiver);
        return Grant.argument(mode, value.type, site).accepts(context, rows, value, reports);
    }
}

export class CheckedCall implements ImplicitlyCopyable {
    constructor() {}
}

export type Selection = FunctionValue | PartialCall | Collection | NewError | DeclaredCall | ScalarCall | CheckedCall | Explicit
    | Pattern;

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
    readonly inputs: Siblings;
    readonly supplied: Child | null;
    readonly checked: boolean;
    readonly expected: TypeId | null;

    constructor(node: NodeId, call: Call | Construct, checked: boolean, expected: TypeId | null) {
        this.expected = expected;
        this.node = node;
        if (is<Call>(call)) {
            this.inputs = call.inputs;
            this.supplied = call.typeArguments;
        } else {
            this.inputs = call.inputs;
            this.supplied = null;
        }
        this.checked = checked;
    }

    count(): uint32 {
        return this.inputs.count;
    }

    argument(syntax: Syntax, position: uint32): NodeId {
        return syntax.child(this.node, this.inputs.first + position);
    }

    private runtimeArity(syntax: Syntax, site: NodeId, expected: uint32, reports: mut<Reports>): boolean {
        const count = this.count();
        if (count !== expected) {
            reports.report(Finding.difference(issueCALL02, syntax.span(this.node), syntax.span(site), expected, count));
            return false;
        }
        return true;
    }

    private arity(syntax: Syntax, site: NodeId, expected: uint32, reports: mut<Reports>): boolean {
        return this.runtimeArity(syntax, site, expected, reports) && this.noTypeArguments(syntax, site, reports);
    }

    private noTypeArguments(syntax: Syntax, site: NodeId, reports: mut<Reports>): boolean {
        const supplied = this.supplied;
        if (supplied === null) return true;
        const list = supplied.of(this.node);
        reports.report(Finding.difference(issueSIG03, syntax.span(list), syntax.span(site), 0, syntax.childCount(list)));
        return false;
    }

    declared(context: mut<Context>, id: DeclarationId, receiver: Receiver | null, constructed: TypeId | null,
        reports: mut<Reports>): DeclaredCall | PartialCall | null {
        const syntax = context.bindings.syntax();
        const definition = context.bindings.definition(id);
        const header = context.headers.at(id);
        if (!is<CallableHeader>(header)) {
            const type = context.headers.typeAt(definition);
            if (type === null) return unwritten(definition);
            reports.report(Finding.difference(issueCALL01, syntax.span(this.node), null, "Callable",
                typeName(context.headers.types().kind(type))));
            return null;
        }
        if (header.external !== null) return unwritten(this.node);
        const count = context.headers.types().parameterCount(header.signature);
        if (!this.runtimeArity(syntax, context.bindings.nameNode(id), count, reports)) return null;
        const owner = receiver === null ? constructed ?? declaredOwner(context.bindings, context.headers, id) : receiver.type;
        const callee = new Callee(id, owner, header);
        const supplied = this.supplied === null ? null : this.supplied.of(this.node);
        const input = receiver === null ? null : receiver.id;
        const selected = callee.select(context, this.node, supplied, input, reports);
        if (selected === null || is<PartialCall>(selected)) return selected;
        const result = constructed ?? context.headers.types().resultType(selected.header.signature);
        return new DeclaredCall(selected, result, input);
    }

    // The callee is a value that has been evaluated.
    through(context: Context, rows: TypedRows, callee: NodeId, id: ExpressionId, reports: mut<Reports>): FunctionValue | null {
        const value = rows.expressions.at(id);
        if (is<Faulty>(value.meaning)) return null;
        const syntax = context.bindings.syntax();
        const types = context.headers.types();
        if (!isFunction(context, value.type)) {
            reports.report(Finding.difference(issueCALL01, syntax.span(callee), null, "Callable", typeName(types.kind(value.type))));
            return null;
        }
        if (!this.arity(syntax, callee, types.parameterCount(value.type), reports)) return null;
        return new FunctionValue(id, value.type);
    }

    factory(context: mut<Context>, callee: NodeId, reports: mut<Reports>): Collection | null {
        const syntax = context.bindings.syntax();
        const list = this.supplied === null ? null : this.supplied.of(this.node);
        if (this.count() !== 1) {
            reports.report(Finding.difference(issueCALL02, syntax.span(this.node), syntax.span(callee), 1, this.count()));
            return null;
        }
        return factory(context, this.node, callee, list, reports);
    }

    construct(context: mut<Context>, data: Construct, reports: mut<Reports>): DeclaredCall | PartialCall | DefaultObject | Collection | NewError | null {
        const syntax = context.bindings.syntax();
        const target = data.target.of(this.node);
        const name = syntax.child(target, 0);
        const value = context.bindings.requireValue(name, reports);
        if (value === null) return null;
        if (is<CoreDeclaration>(value) && value.isCollection()) {
            if (value.denotes(libraryFixedArray)) return array(context, this.node, target, this.count(), reports);
            reports.report(Finding.expectedName(issueCALL05, syntax.span(name), null, "Constructor", spelling(syntax, name)));
            return null;
        }
        if (is<CoreDeclaration>(value) && value.denotes(libraryError)) return this.error(context, target, reports);
        if (!is<ClassValue>(value)) return unwritten(name);
        const header = context.headers.at(value.owner);
        if (!is<ClassHeader>(header)) throw new Error("Missing class header");
        const type = constructed(context, value.owner, header.type, target, reports);
        if (type === null) return null;
        const constructor = context.bindings.initializer(value.owner);
        if (constructor !== null) return this.declared(context, constructor, null, type, reports);
        if (!this.arity(context.bindings.syntax(), context.bindings.nameNode(value.owner), 0, reports)) return null;
        return new DefaultObject(type);
    }

    private error(context: mut<Context>, target: NodeId, reports: mut<Reports>): NewError | null {
        const syntax = context.bindings.syntax();
        const types = syntax.childCount(target) - 1;
        if (types !== 0) {
            reports.report(Finding.difference(issueSIG03, syntax.span(target), null, 0, types));
            return null;
        }
        if (!this.arity(syntax, target, 1, reports)) return null;
        return NewError.select(context);
    }

    select(context: mut<Context>, callee: NodeId, reports: mut<Reports>): Selection | null {
        const syntax = context.bindings.syntax();
        const name = ungroup(syntax, callee);
        if (!is<Identifier>(syntax.production(name))) return unwritten(name);
        const value = context.bindings.requireValue(name, reports);
        if (value === null) return null;
        if (is<Family>(value)) {
            if (value.count() !== 1) return unwritten(name);
            return this.declared(context, value.first, null, null, reports);
        }
        if (is<CoreDeclaration>(value)) {
            if (value.isCollection()) {
                if (reports.report(Finding.expected(issueBODY05, syntax.span(name), null, "Callable"))) {
                    this.noTypeArguments(syntax, name, reports);
                }
                return null;
            }
            if (value.isPatternOperation()) {
                if (this.count() !== 1) {
                    this.arity(syntax, callee, 1, reports);
                    return null;
                }
                const list = this.supplied;
                return Pattern.select(context, this.node, callee, list === null ? null : list.of(this.node), reports);
            }
            if (value.isMoveOperation() || value.isCopyOperation()) {
                if (!this.arity(syntax, callee, 1, reports)) return null;
                return new Explicit(this.node, callee, this.argument(syntax, 0), value.isMoveOperation());
            }
            if (!value.isScalar() && !value.isOverflowScope()) return unwritten(name);
            if (!this.arity(syntax, callee, 1, reports)) return null;
            if (value.isOverflowScope()) return new CheckedCall();
            return new ScalarCall(this.node, callee, scalarDomain(value), this.checked);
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
