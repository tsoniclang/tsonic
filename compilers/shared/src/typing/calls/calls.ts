import { omissions } from "../../signatures/inputs/kinds.js";
import { checksMembers } from "./scalar-inputs.js";
import { IdList } from "../../base/identity/list.js";
import { ungroup } from "../../names/modules/resolution.js";
import { issueBODY05, issueCALL01, issueCALL02, issueCALL05 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { CoreDeclaration } from "../../names/declarations/core.js";
import { type DeclarationId, spelling } from "../../names/declarations/declaration.js";
import { parameters, typeParameterCount } from "../../names/bindings/inputs.js";
import { libraryError } from "../../names/declarations/standard.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { BinderValue, Family } from "../../names/declarations/symbol.js";
import { Error, is, type ImplicitlyCopyable, move, type mut, type uint32 } from "../../platform/core.js";
import { CallableHeader, ClassHeader } from "../../signatures/types/publication.js";
import { Application } from "../../signatures/headers/specialize.js";
import { Siblings } from "../../syntax/nodes/children.js";
import { TypeAlias, Routine } from "../../syntax/nodes/declaration.js";
import { Call, Construct, Member, Spread } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { TypeApplication, ArrayType } from "../../syntax/nodes/type-syntax.js";
import { numericChoices } from "../../types/formation/scalar-choices.js";
import { Kind, kindRefined, kindBoolean, kindString, scalarDomain } from "../../types/domains/domains.js";
import type { TypeId, TypeRange, TypeRow } from "../../types/rows/type-rows.js";
import { type Collection, zeros } from "../collections/arrays.js";
import type { SpreadList } from "../collections/spread.js";
import type { TypedRows } from "../rows/body.js";
import { FunctionValue, isFunction } from "../closures/callables.js";
import type { Context } from "../context/context.js";
import { CharacterCall, ScalarCall } from "../values/conversions.js";
import { DefaultObject, type ExpressionId, Faulty, QuotedRead } from "../rows/expressions.js";
import { NewError } from "../branches/errors.js";
import { Destination, term } from "../places/findings.js";
import { LeftOut, leftOut, Overloads } from "../inference/overloads.js";
import { usable, valueSite, callableCore, constructorArity, notMade } from "../collections/members.js";
import { Pattern } from "../values/patterns.js";
import { type ResourceMember, ResourceUse } from "../resources/resources.js";
import { type Receiver, requiredHeader } from "../inference/interfaces.js";
import {
    Callee,
    classNamed,
    constructed,
    PartialCall,
    WrittenArguments,
    CallArguments,
    SuppliedReceiver,
    lastSpread,
    refuseSpread,
    wrongCount,
    sameQuotes,
    typeCount,
} from "../inputs/callee.js";
import { declaredOwner, type Selected } from "../rows/targets.js";
import { Grant, Explicit } from "../places/transfers.js";

function parameterNode(context: Context, declaration: DeclarationId, position: uint32): NodeId {
    return context.bindings.inputNode(context.bindings.definition(declaration), position);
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

    input(context: Context, position: uint32): Destination {
        const input = context.headers.types().input(this.target.header.signature, position);
        return Destination.parameter(input.type, parameterNode(context, this.target.declaration, position)).passing(
            input.access,
        );
    }

    grant(context: Context, position: uint32): Grant {
        const input = context.headers.types().input(this.target.header.signature, position);
        return Grant.argument(input.access, input.type, parameterNode(context, this.target.declaration, position));
    }

    acceptsReceiver(context: Context, rows: TypedRows, reports: mut<Reports>): boolean {
        const receiver = this.receiver;
        if (receiver === null) {
            return true;
        }
        const definition = context.bindings.definition(this.target.declaration);
        const data = context.bindings.syntax().production(definition);
        const mode = this.target.header.receiver;
        if (!is<Routine>(data) || mode === null) {
            throw new Error("Missing method receiver");
        }
        const written = data.parameters.receiver;
        const site = written === null ? definition : written.of(definition);
        const value = rows.expressions.at(receiver);
        return Grant.argument(mode, value.type, site).accepts(context, rows, receiver, reports);
    }
}

// A call of a function whose result is not known yet. Only its inputs are checked.
export class OpenCall implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    private readonly inputs: TypeRange;

    constructor(declaration: DeclarationId, inputs: TypeRange) {
        this.declaration = declaration;
        this.inputs = inputs;
    }

    input(context: Context, position: uint32): Destination {
        const type = context.headers.types().argument(this.inputs, position);
        const access = context.headers.parameter(this.declaration, position).access;
        return Destination.parameter(type, parameterNode(context, this.declaration, position)).passing(access);
    }

    grant(context: Context, position: uint32): Grant {
        const access = context.headers.parameter(this.declaration, position).access;
        return Grant.argument(
            access,
            context.headers.types().argument(this.inputs, position),
            parameterNode(context, this.declaration, position),
        );
    }
}

export type Construction = Overloads | DeclaredCall | OpenCall | PartialCall | DefaultObject | Collection | NewError;
export type Selection =
    | Overloads
    | FunctionValue
    | PartialCall
    | Collection
    | SpreadList
    | NewError
    | ResourceUse
    | DeclaredCall
    | OpenCall
    | ScalarCall
    | CharacterCall
    | Explicit
    | Pattern;

export class Invocation implements ImplicitlyCopyable {
    readonly node: NodeId;
    // The call itself. It differs only inside of an `unsafe(…)`.
    readonly call: NodeId;
    readonly inputs: Siblings;
    readonly supplied: NodeId | null;
    readonly expected: TypeId | null;
    private readonly like: DeclarationId | null;
    readonly quoted: uint32;
    readonly operator: OperatorUse | null;
    readonly base: SuppliedReceiver | null;

    constructor(
        node: NodeId,
        call: NodeId,
        data: Call | TypeApplication | Construct | Siblings | CallArguments | OperatorUse,
        expected: TypeId | null,
    ) {
        this.expected = expected;
        this.node = node;
        this.call = call;
        this.operator = is<OperatorUse>(data) ? data : null;
        this.base = is<CallArguments>(data) ? data.base : null;
        this.like = is<CallArguments>(data) ? data.like : null;
        this.quoted = is<CallArguments>(data) ? data.quoted : 0;
        if (is<OperatorUse>(data)) {
            this.inputs = new Siblings(0, 2);
        } else if (is<Siblings>(data)) {
            this.inputs = data;
        } else if (is<CallArguments>(data)) {
            this.inputs = data.inputs;
        } else if (is<Call>(data)) {
            this.inputs = data.inputs;
        } else if (is<TypeApplication>(data)) {
            this.inputs = new Siblings(0, 0);
        } else {
            this.inputs = data.inputs;
        }
        this.supplied = is<CallArguments>(data)
            ? data.supplied
            : is<TypeApplication>(data)
              ? call
              : is<Call>(data) && data.typeArguments !== null
                ? data.typeArguments.of(call)
                : null;
    }

    acknowledged(): boolean {
        return !this.node.same(this.call);
    }

    withBase(syntax: Syntax, site: NodeId, receiver: ExpressionId): Invocation {
        const member = syntax.production(site);
        if (!is<Member>(member)) {
            throw new Error("Expected a receiver call");
        }
        const node = member.receiver.of(site);
        const inputs = new Siblings(this.inputs.first - 1, this.inputs.count + 1);
        const data = new CallArguments(inputs, this.supplied, null, 0, new SuppliedReceiver(node, receiver));
        return new Invocation(this.node, this.call, data, this.expected);
    }

    quoting(bindings: Bindings, like: DeclarationId): Invocation {
        const data = new CallArguments(this.inputs, this.supplied, like, bindings.quotedCount(like), this.base);
        return new Invocation(this.node, this.call, data, this.expected);
    }

    callee(syntax: Syntax): NodeId {
        return syntax.child(this.call, 0);
    }

    count(): uint32 {
        return this.inputs.count - this.quoted;
    }

    argument(bindings: Bindings, position: uint32): NodeId {
        const like = this.like;
        return this.written(bindings.syntax(), like === null ? position : bindings.writtenSlot(like, position));
    }

    // The argument for an `ast` parameter.
    quotedArgument(bindings: Bindings, index: uint32): NodeId {
        if (this.like === null) {
            throw new Error("Expected an ast parameter");
        }
        return this.written(bindings.syntax(), bindings.quotedSlot(this.like, index));
    }

    // In `f(...list)` the argument is the list.
    written(syntax: Syntax, slot: uint32): NodeId {
        const base = this.base;
        if (slot === 0 && base !== null) {
            return base.node;
        }
        const node = syntax.child(this.call, this.inputs.first + slot);
        const data = syntax.production(node);
        return is<Spread>(data) ? data.operand.of(node) : node;
    }

    spreads(syntax: Syntax): boolean {
        return lastSpread(syntax, this.call, this.inputs) !== null;
    }

    refusesSpread(syntax: Syntax, site: NodeId | null, reports: mut<Reports>): boolean {
        return refuseSpread(syntax, this.call, this.inputs, site, reports);
    }

    // The first argument gathered into an array, or null for a spread or a fixed list.
    gathered(bindings: Bindings, id: DeclarationId): uint32 | null {
        return this.spreads(bindings.syntax()) ? null : bindings.restSlot(id);
    }

    parameterSlot(bindings: Bindings, id: DeclarationId, position: uint32): uint32 {
        const rest = this.gathered(bindings, id);
        return rest !== null && position > rest ? rest : position;
    }

    parameter(bindings: Bindings, id: DeclarationId, position: uint32): NodeId {
        return bindings.inputNode(bindings.definition(id), this.parameterSlot(bindings, id, position));
    }

    // What the parameter wants for the argument at this position. For a remaining argument it is an element of the array.
    place(context: Context, target: DeclaredCall | PartialCall | OpenCall, position: uint32): Destination {
        const id = is<DeclaredCall>(target)
            ? target.target.declaration
            : is<PartialCall>(target)
              ? target.callee.declaration
              : target.declaration;
        const rest = this.gathered(context.bindings, id);
        const slot = this.parameterSlot(context.bindings, id, position);
        const input = is<PartialCall>(target)
            ? Destination.parameter(target.input(context, slot), this.parameter(context.bindings, id, slot)).passing(
                  context.headers.types().parameterAccess(target.pattern.header.signature, slot),
              )
            : is<DeclaredCall>(target)
              ? target.input(context, slot)
              : target.input(context, slot);
        return rest !== null && slot === rest ? input.element(context.headers.types()) : input;
    }

    // Where a value stands that a function gets. The array of the remaining arguments stands at the call.
    site(bindings: Bindings, id: DeclarationId, position: uint32): NodeId {
        const rest = this.gathered(bindings, id);
        return rest !== null && rest === position ? this.call : this.argument(bindings, position);
    }

    signed(bindings: Bindings, slot: uint32): uint32 | null {
        return this.like === null ? slot : bindings.signedSlot(this.like, slot);
    }

    suits(bindings: Bindings, id: DeclarationId): boolean {
        return sameQuotes(bindings, id, this.like, this.quoted);
    }

    private runtimeArity(syntax: Syntax, site: NodeId, expected: uint32, reports: mut<Reports>): boolean {
        if (this.refusesSpread(syntax, site, reports)) {
            return false;
        }
        if (this.inputs.count === expected) {
            return true;
        }
        reports.report(
            Finding.difference(issueCALL02, syntax.span(this.call), syntax.span(site), expected, this.inputs.count),
        );
        return false;
    }

    miscounted(bindings: Bindings, id: DeclarationId): Finding | null {
        return wrongCount(bindings, id, this.call, this.inputs);
    }

    private counts(bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        const finding = this.miscounted(bindings, id);
        if (finding === null) {
            return true;
        }
        reports.report(move(finding));
        return false;
    }

    arity(syntax: Syntax, site: NodeId, expected: uint32, reports: mut<Reports>): boolean {
        return this.runtimeArity(syntax, site, expected, reports) && this.noTypeArguments(syntax, site, reports);
    }

    primitiveArity(syntax: Syntax, site: NodeId, count: uint32, parameters: uint32, reports: mut<Reports>): boolean {
        if (!this.runtimeArity(syntax, site, count, reports)) {
            return false;
        }
        const list = this.supplied;
        return typeCount(syntax, site, list, parameters, reports);
    }

    typeArgument(syntax: Syntax): NodeId | null {
        return this.supplied === null ? null : syntax.child(this.supplied, 0);
    }

    private noTypeArguments(syntax: Syntax, site: NodeId, reports: mut<Reports>): boolean {
        const list = this.supplied;
        return typeCount(syntax, site, list, 0, reports);
    }

    declared(
        context: mut<Context>,
        id: DeclarationId,
        receiver: Receiver | null,
        constructed: TypeId | null,
        reports: mut<Reports>,
    ): DeclaredCall | OpenCall | PartialCall | null {
        const syntax = context.bindings.syntax();
        const definition = context.bindings.definition(id);
        if (context.headers.openResult(id)) {
            return this.open(context, id, receiver, reports);
        }
        const header = context.headers.at(id);
        if (!is<CallableHeader>(header)) {
            const type = context.headers.typeAt(definition);
            if (type === null) {
                context.trials.need(this.call, id, reports);
                return null;
            }
            reports.report(
                Finding.difference(issueCALL01, syntax.span(this.call), null, "Callable", term(context, type)),
            );
            return null;
        }
        if (!this.counts(context.bindings, id, reports)) {
            return null;
        }
        const owner =
            receiver === null ? (constructed ?? declaredOwner(context.bindings, context.headers, id)) : receiver.type;
        const bound = receiver === null ? null : receiver.requirement;
        const supplied = this.supplied;
        const callee =
            bound === null
                ? new Callee(id, owner, header, null, supplied)
                : new Callee(id, owner, requiredHeader(context, bound, header), bound.head, supplied);
        const input = receiver === null || (bound !== null && header.receiver === null) ? null : receiver.id;
        const selected = callee.select(context, this.call, input, reports);
        if (selected === null || is<PartialCall>(selected)) {
            return selected;
        }
        const result = constructed ?? context.headers.types().resultType(selected.header.signature);
        return new DeclaredCall(selected, result, input);
    }

    // As `declared`, for a candidate. It ends the check if the result is not known.
    candidate(
        context: mut<Context>,
        id: DeclarationId,
        receiver: Receiver | null,
        constructed: TypeId | null,
        reports: mut<Reports>,
    ): DeclaredCall | PartialCall | null {
        const call = this.declared(context, id, receiver, constructed, reports);
        if (!is<OpenCall>(call)) {
            return call;
        }
        context.trials.need(this.call, id, reports);
        return null;
    }

    // A call that its inputs exclude does not ask for the result.
    private open(
        context: mut<Context>,
        id: DeclarationId,
        receiver: Receiver | null,
        reports: mut<Reports>,
    ): OpenCall | null {
        const syntax = context.bindings.syntax();
        const definition = context.bindings.definition(id);
        const inputs = parameters(syntax, definition);
        const count: uint32 = inputs === null ? 0 : inputs.count;
        if (!this.counts(context.bindings, id, reports)) {
            return null;
        }
        const supplied = this.supplied;
        if (supplied !== null && !new WrittenArguments(id, supplied, false).admitted(context, reports)) {
            return null;
        }
        if (typeParameterCount(syntax, definition) !== 0) {
            context.trials.need(this.call, id, reports);
            return null;
        }
        const owner = receiver === null ? null : receiver.type;
        const site = syntax.span(this.call);
        const projection = new Application(id, owner).bind(context.headers, new IdList<TypeRow>(), site, reports);
        if (projection === null) {
            return null;
        }
        let items = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < count - context.bindings.quotedCount(id); i += 1) {
            const input = context.headers.parameter(id, i);
            const type = projection.project(context.headers, input.type, site, reports);
            if (type === null) {
                return null;
            }
            items.append(type);
        }
        return new OpenCall(id, context.headers.editTypes().list(items));
    }

    chosen(
        context: mut<Context>,
        family: Family,
        receiver: Receiver | null,
        constructed: TypeId | null,
        reports: mut<Reports>,
    ): Overloads | DeclaredCall | OpenCall | PartialCall | null {
        const missing = leftOut(context.bindings, family.first);
        if (
            family.count() === 1 &&
            missing === null &&
            (constructed !== null || !checksMembers(context, family.first, this.count()))
        ) {
            return this.declared(context, family.first, receiver, constructed, reports);
        }
        return new Overloads(family, null, receiver, constructed, new LeftOut(missing, null));
    }

    // The callee is a value that has been evaluated.
    through(
        context: Context,
        rows: TypedRows,
        callee: NodeId,
        id: ExpressionId,
        reports: mut<Reports>,
    ): FunctionValue | null {
        const value = rows.expressions.at(id);
        if (is<Faulty>(value.meaning)) {
            return null;
        }
        const syntax = context.bindings.syntax();
        const types = context.headers.types();
        if (!isFunction(context, value.type)) {
            const form = value.meaning;
            const related = is<QuotedRead>(form) ? syntax.span(form.declaration) : null;
            reports.report(
                Finding.difference(issueCALL01, syntax.span(callee), related, "Callable", term(context, value.type)),
            );
            return null;
        }
        if (!this.arity(syntax, callee, types.parameterCount(value.type), reports)) {
            return null;
        }
        return new FunctionValue(id, value.type);
    }

    construct(context: mut<Context>, rows: TypedRows, data: Construct, reports: mut<Reports>): Construction | null {
        const syntax = context.bindings.syntax();
        const target = data.target.of(this.call);
        if (is<ArrayType>(syntax.production(target))) {
            return zeros(context, this.call, target, this.count(), reports);
        }
        const name = syntax.child(target, 0);
        const value = context.bindings.requireValue(name, reports);
        if (value === null) {
            return null;
        }
        if (is<CoreDeclaration>(value) && value.denotes(libraryError)) {
            return this.error(context, target, reports);
        }
        const source = classNamed(context, value);
        if (source === null) {
            const related = valueSite(context, rows, value);
            reports.report(
                Finding.expectedName(issueCALL05, syntax.span(name), related, "Constructor", spelling(syntax, name)),
            );
            return null;
        }
        const owner = source.owner;
        if (source.closed && !constructorArity(syntax, target, 0, reports)) {
            return null;
        }
        const type = source.closed ? source.type : constructed(context, owner, source.type, target, reports);
        if (type === null) {
            return null;
        }
        const constructor = context.bindings.initializer(owner);
        if (constructor !== null) {
            const family = usable(context, constructor, name, reports);
            return family === null ? null : this.chosen(context, family, null, type, reports);
        }
        const header = context.headers.at(owner);
        if (is<ClassHeader>(header) && header.rule !== null) {
            reports.report(notMade(context, owner, name));
            return null;
        }
        if (!this.arity(context.bindings.syntax(), context.bindings.nameNode(owner), 0, reports)) {
            return null;
        }
        return new DefaultObject(type);
    }

    private error(context: mut<Context>, target: NodeId, reports: mut<Reports>): NewError | null {
        const syntax = context.bindings.syntax();
        if (!constructorArity(syntax, target, 0, reports)) {
            return null;
        }
        if (!this.arity(syntax, target, 1, reports)) {
            return null;
        }
        return NewError.select(context);
    }

    member(
        context: mut<Context>,
        rows: TypedRows,
        callee: NodeId,
        target: ResourceMember,
        reports: mut<Reports>,
    ): ResourceUse | null {
        const syntax = context.bindings.syntax();
        const count = target.offer.form.expects(this.count());
        if (!this.noTypeArguments(syntax, callee, reports) || !this.runtimeArity(syntax, callee, count, reports)) {
            return null;
        }
        return ResourceUse.member(context, rows, target, reports);
    }

    select(context: mut<Context>, callee: NodeId, reports: mut<Reports>): Selection | null {
        const syntax = context.bindings.syntax();
        const name = ungroup(syntax, callee);
        const value = context.bindings.requireValue(name, reports);
        if (value === null) {
            return null;
        }
        if (is<Family>(value)) {
            return this.chosen(context, value, null, null, reports);
        }
        if (is<BinderValue>(value)) {
            const target = context.headers.typeAt(value.site);
            if (target !== null && is<TypeAlias>(syntax.production(value.site))) {
                const owner = context.bindings.ownerOf(value.site);
                if (owner === null || !context.headers.types().kind(target).same(kindRefined)) {
                    reports.report(Finding.expected(issueBODY05, syntax.span(name), syntax.span(value.site), "Callable"));
                    return null;
                }
                if (!this.runtimeArity(syntax, callee, 1, reports)) {
                    return null;
                }
                const supplied = this.supplied;
                const site = syntax.span(this.call);
                const defaults = omissions(syntax, owner);
                let actuals = supplied === null ? new IdList<TypeRow>() : new WrittenArguments(owner, supplied, false).read(context, reports);
                if (actuals === null) {
                    return null;
                }
                if (!context.headers.complete(defaults, actuals, reports, site)) {
                    return null;
                }
                const application = new Application(owner, null).bind(context.headers, actuals, site, reports);
                if (application === null || !application.checks(context.headers, owner, context.declaration, site, reports)) {
                    return null;
                }
                const result = application.project(context.headers, target, site, reports);
                return result === null ? null : new ScalarCall(this.call, callee, result);
            }
            const types = context.headers.types();
            if (
                target === null ||
                types.staticDomain(target) !== null ||
                numericChoices(types, context.declared(target), false) === null
            ) {
                reports.report(Finding.expected(issueBODY05, syntax.span(name), syntax.span(value.site), "Callable"));
                return null;
            }
            return this.arity(syntax, callee, 1, reports) ? new ScalarCall(this.call, callee, target) : null;
        }
        if (is<CoreDeclaration>(value)) {
            if (!callableCore(value)) {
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
                return Pattern.select(context, callee, list, value.isShapeOperation(), reports);
            }
            if (value.isMoveOperation()) {
                if (!this.arity(syntax, callee, 1, reports)) {
                    return null;
                }
                return new Explicit(this.call, callee, this.argument(context.bindings, 0), true);
            }
            if (!this.arity(syntax, callee, 1, reports)) {
                return null;
            }
            if (value.isBase()) {
                return new ScalarCall(this.call, callee, null);
            }
            if (value.isTextRead() || value.isBooleanRead()) {
                const kind = value.isTextRead() ? kindString : kindBoolean;
                return new ScalarCall(this.call, callee, context.headers.types().existingPrimitive(kind));
            }
            if (value.isCharacter()) {
                return new CharacterCall(this.call);
            }
            return new ScalarCall(
                this.call,
                callee,
                context.headers.types().existingPrimitive(new Kind(scalarDomain(value))),
            );
        }
        throw new Error("Expected a declared function");
    }
}

// An operator that a class declares. An operand is null while it waits for the choice.
export class OperatorUse implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly overloads: Overloads;
    readonly left: ExpressionId | null;
    readonly right: ExpressionId | null;

    constructor(node: NodeId, overloads: Overloads, left: ExpressionId | null, right: ExpressionId | null) {
        this.node = node;
        this.overloads = overloads;
        this.left = left;
        this.right = right;
    }

    invocation(): Invocation {
        return new Invocation(this.node, this.node, this, null);
    }
}
