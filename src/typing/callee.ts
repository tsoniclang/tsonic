import { GivenConstructor, misfit } from "../signatures/constructor-bounds.js";
import { meetsShape } from "../signatures/shape-bounds.js";
import { IdList } from "../base/id-list.js";
import { issueBOUND01, issueKIND02, issueKIND03, issueSIG03 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import type { DeclarationId } from "../names/declaration.js";
import { requiredCount } from "../names/arguments.js";
import { typeParameterCount, typeParameters } from "../names/inputs.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List } from "../platform/list.js";
import { Filled, permitsNumbers, permitsTransfer, ThreadInput } from "../signatures/applications.js";
import { type CallableHeader, ClassHeader } from "../signatures/publication.js";
import { Application, Specialization } from "../signatures/specialize.js";
import type { Contract } from "../signatures/contracts.js";
import type { Span } from "../source/span.js";
import type { Node, NodeId } from "../syntax/node.js";
import type { Syntax } from "../syntax/tree.js";
import { kindInterface, kindVoid } from "../types/domains.js";
import { sized } from "../types/requirements.js";
import { ClassType, ConstructorType, noArguments, sameTypeId, type TypeId, type TypeList, type TypeRow, Variable } from "../types/type-rows.js";
import type { ExpressionId } from "./expressions.js";
import type { Context } from "./context.js";
import { writtenType } from "./static.js";
import { Selected } from "./targets.js";
import { BinderValue, ClassValue, type ValueBinding } from "../names/symbol.js";

// The type argument of an operation that has exactly one. `callee` is what stands before the list.
export function onlyArgument(syntax: Syntax, callee: NodeId, list: NodeId | null, reports: mut<Reports>): NodeId | null {
    const count: uint32 = list === null ? 0 : syntax.childCount(list);
    if (list !== null && count === 1) return syntax.child(list, 0);
    reports.report(Finding.difference(issueSIG03, syntax.span(list ?? callee), null, 1, count));
    return null;
}

export class Argument implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    private readonly index: uint32;

    constructor(declaration: DeclarationId, index: uint32) {
        this.declaration = declaration;
        this.index = index;
    }

    // A type constructor with the right number of arguments, if it accepts all that the parameter permits.
    private fitting(context: mut<Context>, actual: TypeId, site: NodeId, reports: mut<Reports>): TypeId | null {
        const syntax = context.bindings.syntax();
        const given = new GivenConstructor(actual, new Variable(this.declaration, this.index, false));
        const unmet = misfit(context.bindings, context.headers, given, syntax.span(site), reports);
        if (reports.stopped()) return null;
        if (unmet === null) return actual;
        const arity = context.headers.types().constructorArity(actual);
        reports.report(Finding.difference(issueKIND02, syntax.span(site), syntax.span(unmet), arity, 0));
        return null;
    }

    check(context: mut<Context>, actual: TypeId, site: NodeId, binder: NodeId, reports: mut<Reports>): TypeId | null {
        const domain = context.headers.types().bounds.binderDomain(this.declaration, this.index);
        const types = context.headers.types();
        const syntax = context.bindings.syntax();
        if (!sized(types, actual, reports, syntax.span(site))) return null;
        if (types.kind(actual).same(kindVoid)) {
            const reason = context.headers.valueRequirement(this.declaration, this.index);
            if (reason !== null) {
                reports.report(reason.missing(syntax.span(site)));
                return null;
            }
        }
        const arity = types.bounds.binderArity(this.declaration, this.index);
        const found = types.constructorArity(actual);
        if (arity !== found) {
            reports.report(Finding.difference(issueKIND02, syntax.span(site), syntax.span(binder), arity, found));
            return null;
        }
        if (arity !== 0) return this.fitting(context, actual, site, reports);
        if (!sameTypeId(domain, types.staticDomain(actual))) {
            reports.report(Finding.plain(issueKIND03, syntax.span(site), syntax.span(binder)));
            return null;
        }
        const permission = types.bounds.transferBound(this.declaration, this.index);
        if (!permitsNumbers(types, types.bounds.numbers(this.declaration, this.index), actual)
            || !permitsTransfer(types, permission, actual, reports, syntax.span(site))) {
            if (!reports.stopped()) reports.report(Finding.plain(issueBOUND01, syntax.span(site), syntax.span(binder)));
            return null;
        }
        if (!types.bounds.threadConstrained(this.declaration, this.index)) return actual;
        const input = new ThreadInput(actual, syntax.span(site));
        const parameter = new Variable(this.declaration, this.index, false);
        if (context.headers.permitsThreads(syntax, parameter, input, reports)) return actual;
        if (!reports.stopped()) reports.report(Finding.plain(issueBOUND01, syntax.span(site), syntax.span(binder)));
        return null;
    }
}

// A class head starts with its name. A call's type argument list starts with the first argument.
export class WrittenArguments implements ImplicitlyCopyable {
    private readonly declaration: DeclarationId;
    private readonly supplied: NodeId;
    private readonly first: uint32;

    constructor(declaration: DeclarationId, supplied: NodeId, first: uint32) {
        this.declaration = declaration;
        this.supplied = supplied;
        this.first = first;
    }

    // Whether the declaration has a parameter for each argument. A call can leave out the last ones, and a class those with a default.
    admitted(context: Context, reports: mut<Reports>): boolean {
        const syntax = context.bindings.syntax();
        const expected = typeParameterCount(syntax, context.bindings.definition(this.declaration));
        const count = syntax.childCount(this.supplied) - this.first;
        const least: uint32 = this.first === 0 ? 0 : requiredCount(syntax, context.bindings.definition(this.declaration));
        if (count <= expected && count >= least) return true;
        const declared = syntax.span(context.bindings.nameNode(this.declaration));
        reports.report(Finding.difference(issueSIG03, syntax.span(this.supplied), declared, count < least ? least : expected, count));
        return false;
    }

    private argument(context: mut<Context>, index: uint32, site: NodeId, binder: NodeId, reports: mut<Reports>): TypeId | null {
        const domain = context.headers.types().bounds.binderDomain(this.declaration, index);
        const constructor = context.headers.types().bounds.binderArity(this.declaration, index) === 0 ? null
            : context.headers.constructorNamed(context.bindings, site);
        const actual = constructor ?? writtenType(context, site, binder, domain, reports);
        if (actual === null) return null;
        return new Argument(this.declaration, index).check(context, actual, site, binder, reports);
    }

    read(context: mut<Context>, reports: mut<Reports>): IdList<TypeRow> | null {
        if (!this.admitted(context, reports)) return null;
        const syntax = context.bindings.syntax();
        const parameters = typeParameters(syntax, context.bindings.definition(this.declaration));
        const count = syntax.childCount(this.supplied) - this.first;
        let actuals = new IdList<TypeRow>();
        if (parameters !== null) {
            for (let slot: uint32 = 0; slot < count; slot += 1) {
                const node = context.bindings.syntax().child(this.supplied, slot + this.first);
                const binder = context.bindings.syntax().child(parameters, slot);
                const type = this.argument(context, slot, node, binder, reports);
                if (type === null) return null;
                actuals.append(type);
            }
        }
        if (this.first === 0) return move(actuals);
        const site = context.bindings.syntax().span(this.supplied);
        return context.headers.complete(this.declaration, actuals, reports, site) ? move(actuals) : null;
    }
}

export function constructed(context: mut<Context>, id: DeclarationId, type: TypeId, target: NodeId,
    reports: mut<Reports>): TypeId | null {
    const syntax = context.bindings.syntax();
    if (syntax.childCount(target) === 1 && !context.headers.types().open(type)) return type;
    const actuals = new WrittenArguments(id, target, 1).read(context, reports);
    if (actuals === null) return null;
    const site = context.bindings.syntax().span(target);
    const projection = new Application(id, null).bind(context.headers, actuals, site, reports);
    return projection === null ? null : projection.project(context.headers, type, site, reports);
}

// The class behind the name in `new`. The type is that of the class, or a closed type that says the arguments already.
export class NamedClass implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly type: TypeId;
    readonly closed: boolean;

    constructor(owner: DeclarationId, type: TypeId, closed: boolean) {
        this.owner = owner;
        this.type = type;
        this.closed = closed;
    }
}

// In a text of `code` a type parameter stands for a closed type. Null if there is no class.
export function classNamed(context: Context, value: ValueBinding): NamedClass | null {
    const type = is<BinderValue>(value) ? context.headers.typeAt(value.site) : null;
    const shape = type === null ? null : context.headers.types().at(type).shape;
    if (type !== null && is<ClassType>(shape)) return new NamedClass(shape.declaration, type, true);
    const owner = is<ClassValue>(value) ? value.owner : is<ConstructorType>(shape) ? shape.declaration : null;
    if (owner === null) return null;
    const header = context.headers.at(owner);
    if (!is<ClassHeader>(header)) throw new Error("Missing class header");
    return new NamedClass(owner, header.type, false);
}

// An interface with type arguments in the bound of a type parameter.
export class BoundPattern implements ImplicitlyCopyable {
    readonly slot: uint32;
    readonly pattern: TypeId;

    constructor(slot: uint32, pattern: TypeId) {
        this.slot = slot;
        this.pattern = pattern;
    }
}

// The name belongs to the declaration. The arguments and receiver belong to this use.
export class Callee implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly owner: TypeId | null;
    readonly header: CallableHeader;
    readonly bound: NodeId | null;

    private readonly supplied: NodeId | null;

    constructor(declaration: DeclarationId, owner: TypeId | null, header: CallableHeader,
        bound: NodeId | null, supplied: NodeId | null) {
        this.supplied = supplied;
        this.bound = bound;
        this.declaration = declaration;
        this.owner = owner;
        this.header = header;
    }

    select(context: mut<Context>, node: NodeId, receiver: ExpressionId | null,
        reports: mut<Reports>): Selected | PartialCall | null {
        const id = this.declaration;
        const supplied = this.supplied;
        const count = typeParameterCount(context.bindings.syntax(), context.bindings.definition(id));
        const owner = this.owner;
        const types = context.headers.types();
        // The contract of an external operation depends on the arguments of its class, also if its signature does not name them.
        const applied = owner !== null && (types.open(this.header.signature)
            || (this.header.external !== null && types.argumentCount(owner) !== 0));
        if (supplied === null && count === 0 && !applied) {
            return new Selected(id, this.owner, noArguments, this.header, this.bound);
        }
        let actuals = supplied === null ? new IdList<TypeRow>() : new WrittenArguments(id, supplied, 0).read(context, reports);
        if (actuals === null) return null;
        const written = actuals.count();
        for (let slot = written; slot < count; slot += 1) actuals.append(context.headers.editTypes().asked(id, slot));
        const projected = this.apply(context, node, actuals, null, reports);
        if (projected === null || written === count) return projected;
        return new PartialCall(this, projected, written, receiver, false);
    }

    private bounds(context: mut<Context>, projection: Specialization, inferred: IdList<Node> | null,
        reports: mut<Reports>): boolean {
        const scope = projection.callable;
        if (scope === null) return true;
        const syntax = context.bindings.syntax();
        const supplied = this.supplied;
        const written: uint32 = supplied === null ? 0 : syntax.childCount(supplied);
        if (inferred === null && written < scope.count) return true;
        const enclosing = this.bound === null ? projection.enclosing : context.headers.bound(this.bound).environment;
        for (let i: uint32 = 0; i < scope.count; i += 1) {
            const node = inferred !== null && i >= written ? inferred.at(i - written)
                : supplied === null ? null : syntax.child(supplied, i);
            if (node === null) throw new Error("Missing origin of a type argument");
            const site = syntax.span(node);
            const filled = Filled.at(context.headers.types(), scope, enclosing, i);
            const missing = context.headers.missing(filled, site, reports);
            if (reports.stopped()) return false;
            if (!meetsShape(context.bindings, context.headers, filled, site, reports)) {
                if (reports.stopped()) return false;
                const parameters = typeParameters(syntax, context.bindings.definition(scope.owner));
                if (parameters === null) throw new Error("Missing type parameters");
                reports.report(Finding.plain(issueBOUND01, site, syntax.span(syntax.child(parameters, i))));
                return false;
            }
            if (missing !== null) {
                reports.report(Finding.plain(issueBOUND01, site, syntax.span(missing)));
                return false;
            }
        }
        return true;
    }

    private specialized(context: mut<Context>, actuals: TypeList, site: Span, reports: mut<Reports>): Specialization | null {
        return new Application(this.declaration, this.bound === null ? this.owner : null).bind(context.headers, actuals, site, reports);
    }

    // The interfaces with type arguments among the bounds of this function, for the type arguments of a call.
    bounded(context: mut<Context>, actuals: TypeList, site: Span, reports: mut<Reports>): List<BoundPattern> {
        let found = createList<BoundPattern>();
        const projection = this.specialized(context, actuals, site, reports);
        if (projection === null) return move(found);
        const head = this.bound;
        const scope = head === null ? projection : new Specialization(context.headers.bound(head).environment, projection.callable);
        for (let slot: uint32 = 0; slot < actuals.count(); slot += 1) {
            const parameter = context.headers.editTypes().parameter(this.declaration, slot);
            for (let i: uint32 = 0; i < context.headers.claimCount(parameter); i += 1) {
                const claim: Contract = context.headers.claim(parameter, i);
                let items = new IdList<TypeRow>();
                for (let at: uint32 = 0; at < claim.environment.count; at += 1) {
                    const written = context.headers.types().substitutionArgument(claim.environment, at);
                    const item = scope.project(context.headers, written, site, reports);
                    if (item === null) return move(found);
                    items.append(item);
                }
                const type = context.headers.editTypes().nominal(claim.environment.owner, items, kindInterface);
                if (context.headers.types().open(type)) appendRow(found, new BoundPattern(slot, type));
            }
        }
        return move(found);
    }

    apply(context: mut<Context>, node: NodeId, actuals: TypeList, inferred: IdList<Node> | null,
        reports: mut<Reports>): Selected | null {
        const site = context.bindings.syntax().span(node);
        const projection = this.specialized(context, actuals, site, reports);
        if (projection === null || !this.bounds(context, projection, inferred, reports)) return null;
        const signature = projection.signature(context.bindings, context.headers, this.header, site, reports);
        if (signature === null) return null;
        return new Selected(this.declaration, this.owner, projection.actuals(), signature, this.bound);
    }
}

// The projected types describe equations. Only a fully solved call becomes a typed expression.
export class PartialCall implements ImplicitlyCopyable {
    readonly callee: Callee;
    readonly pattern: Selected;
    readonly written: uint32;
    readonly receiver: ExpressionId | null;
    // Whether the claims of types can say type arguments.
    readonly claims: boolean;

    constructor(callee: Callee, pattern: Selected, written: uint32, receiver: ExpressionId | null, claims: boolean) {
        this.claims = claims;
        this.callee = callee;
        this.pattern = pattern;
        this.written = written;
        this.receiver = receiver;
    }

    // The interfaces with open arguments among the bounds.
    bounds(context: mut<Context>, node: NodeId, reports: mut<Reports>): List<BoundPattern> {
        let actuals = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < this.pattern.actuals.count; i += 1) actuals.append(context.headers.types().argument(this.pattern.actuals, i));
        const site = context.bindings.syntax().span(node);
        return this.callee.bounded(context, actuals, site, reports);
    }

    withClaims(): PartialCall { return new PartialCall(this.callee, this.pattern, this.written, this.receiver, true); }

    input(context: Context, position: uint32): TypeId {
        return context.headers.types().parameterType(this.pattern.header.signature, position);
    }
}
