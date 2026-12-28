import { IdList } from "../../base/identity/list.js";
import { ungroup } from "../../names/modules/resolution.js";
import { issueLINK10, issueBODY05, issueCALL01, issueCALL02, issueCALL03, issueCALL05, issueSIG03 } from "../../diagnostics/codes.js";
import { Advice } from "../../diagnostics/detail.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { CoreDeclaration } from "../../names/declarations/core.js";
import { type DeclarationId, spelling } from "../../names/declarations/declaration.js";
import { parameters, typeParameterCount } from "../../names/bindings/inputs.js";
import { libraryError, libraryRegExp, libraryUnknown } from "../../names/declarations/standard.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { BinderValue, Family, firstSource, LocalValue, ParameterValue, type ValueBinding } from "../../names/declarations/symbol.js";
import { type borrow, Error, is, type ImplicitlyCopyable, move, type mut, type uint32 } from "../../platform/core.js";
import { CallableHeader, ClassHeader } from "../../signatures/types/publication.js";
import { Application } from "../../signatures/headers/specialize.js";
import type { Span } from "../../source/span.js";
import { type Child, Siblings } from "../../syntax/nodes/children.js";
import { Routine } from "../../syntax/nodes/declaration.js";
import { Call, Construct, Spread } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { ArrayType } from "../../syntax/nodes/type-syntax.js";
import { scalarDomain, hasEntries, libraryKind } from "../../types/domains/domains.js";
import type { TypeId, TypeRange, TypeRow } from "../../types/rows/type-rows.js";
import { type Collection, factory, zeros } from "../collections/arrays.js";
import type { SpreadList } from "../collections/spread.js";
import type { TypedRows } from "../rows/body.js";
import { FunctionValue, isFunction } from "../closures/callables.js";
import type { Context } from "../context/context.js";
import { CharacterCall, ScalarCall } from "../values/conversions.js";
import { DefaultObject, type ExpressionId, Faulty } from "../rows/expressions.js";
import { NewError } from "../branches/errors.js";
import { Destination, term } from "../places/findings.js";
import { LeftOut, leftOutMember, leftOut, Overloads } from "../inference/overloads.js";
import { usable } from "../collections/members.js";
import { Pattern } from "../values/patterns.js";
import { shapeNumber } from "../rows/offers.js";
import { creates, namedOffer, type ResourceMember, ResourceUse } from "../resources/resources.js";
import { type Receiver, requiredHeader } from "../inference/interfaces.js";
import { Callee, classNamed, constructed, PartialCall, WrittenArguments } from "../inputs/callee.js";
import { declaredOwner, type Selected } from "../rows/targets.js";
import { Grant, Explicit } from "../places/transfers.js";
import { numberNamed, Wrapping } from "../resources/unknowns.js";

// The name that a value was declared with, for what can only be called or constructed in another way.
function named(context: Context, rows: TypedRows, value: ValueBinding): Span | null {
    const syntax = context.bindings.syntax();
    const owner = firstSource(value);
    if (owner !== null) return syntax.span(context.bindings.nameNode(owner));
    if (is<BinderValue>(value)) return syntax.span(syntax.child(value.site, 0));
    if (is<LocalValue>(value)) return syntax.span(syntax.child(value.site, 0));
    const local = is<ParameterValue>(value) ? rows.locals.resolve(value) : null;
    return local === null ? null : syntax.span(syntax.child(rows.locals.at(local).site, 0));
}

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
        return Destination.parameter(context.headers.types().parameterType(this.target.header.signature, position),
            parameterNode(context, this.target.declaration, position));
    }

    grant(context: Context, position: uint32): Grant {
        const input = context.headers.types().input(this.target.header.signature, position);
        return Grant.argument(input.access, input.type, parameterNode(context, this.target.declaration, position));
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

// A call of a function whose result is not known yet. Only its inputs are checked.
export class OpenCall implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    private readonly inputs: TypeRange;

    constructor(declaration: DeclarationId, inputs: TypeRange) {
        this.declaration = declaration;
        this.inputs = inputs;
    }

    input(context: Context, position: uint32): Destination {
        return Destination.parameter(context.headers.types().argument(this.inputs, position), parameterNode(context, this.declaration, position));
    }

    grant(context: Context, position: uint32): Grant {
        const access = context.headers.parameter(this.declaration, position).access;
        return Grant.argument(access, context.headers.types().argument(this.inputs, position), parameterNode(context, this.declaration, position));
    }
}

export class CheckedCall implements ImplicitlyCopyable {
    constructor() {}
}

// The other names of the core are types, or are only meant for `new`.
function called(value: CoreDeclaration): boolean {
    return value.isComptimeOperation() || value.isPatternOperation() || value.isMoveOperation() || value.isCopyOperation()
        || value.isScalar() || value.isCharacter() || value.isOverflowScope();
}

export type Construction = Overloads | DeclaredCall | OpenCall | PartialCall | DefaultObject | Collection | NewError | ResourceUse;
export type Selection = Overloads | FunctionValue | PartialCall | Collection | SpreadList | NewError | ResourceUse | DeclaredCall | OpenCall | ScalarCall | CharacterCall | CheckedCall
    | Explicit | Pattern | Wrapping;

const noRest = "An array with ... goes only to an input with ..., as in function sum(...values: Slice<int32>). Give the array itself.";
const oneArray = "An array with ... gives the whole input, so no other value can stand before it there. Put all of them into one array.";

function misplacedSpread(syntax: Syntax, spread: NodeId, site: NodeId | null, reason: string): Finding {
    return Finding.advised(new Advice(issueCALL03.diagnostic, null, null, reason), syntax.span(spread), site === null ? null : syntax.span(site));
}

// Whether the class behind `new` has as many type arguments as it needs.
function typed(syntax: Syntax, target: NodeId, expected: uint32, reports: mut<Reports>): boolean {
    const count = syntax.childCount(target) - 1;
    if (count === expected) return true;
    reports.report(Finding.difference(issueSIG03, syntax.span(target), null, expected, count));
    return false;
}

// Nothing says how the platform makes a value of this class.
function notMade(context: Context, owner: DeclarationId, name: NodeId): Finding {
    const bindings: borrow<Bindings> = context.bindings;
    const syntax = bindings.syntax();
    const site = syntax.span(name);
    const missing = leftOutMember(bindings, owner, "constructor");
    if (missing === null) {
        return Finding.expectedName(issueCALL05, site, syntax.span(bindings.nameNode(owner)), "Constructor", spelling(syntax, name));
    }
    const omission = syntax.items.omission(missing);
    return Finding.unavailable(issueLINK10, site, omission.name, omission.reason);
}

// The arguments of a call of a function with `ast` parameters.
class QuotingArguments implements ImplicitlyCopyable {
    readonly inputs: Siblings;
    readonly supplied: Child | null;
    // A function whose `ast` parameters are at the places of the arrows.
    readonly like: DeclarationId;
    readonly quoted: uint32;

    constructor(inputs: Siblings, supplied: Child | null, like: DeclarationId, quoted: uint32) {
        this.inputs = inputs;
        this.supplied = supplied;
        this.like = like;
        this.quoted = quoted;
    }
}

export class Invocation implements ImplicitlyCopyable {
    // The expression that has the result.
    readonly node: NodeId;
    // The call itself. It differs only inside of an `unsafe(…)`.
    readonly call: NodeId;
    readonly inputs: Siblings;
    readonly supplied: Child | null;
    readonly checked: boolean;
    readonly expected: TypeId | null;
    private readonly like: DeclarationId | null;
    readonly quoted: uint32;

    readonly operator: OperatorUse | null;

    constructor(node: NodeId, call: NodeId, data: Call | Construct | Siblings | QuotingArguments | OperatorUse, checked: boolean, expected: TypeId | null) {
        this.expected = expected;
        this.node = node;
        this.call = call;
        this.operator = is<OperatorUse>(data) ? data : null;
        this.like = is<QuotingArguments>(data) ? data.like : null;
        this.quoted = is<QuotingArguments>(data) ? data.quoted : 0;
        if (is<OperatorUse>(data)) {
            this.inputs = new Siblings(0, 2);
            this.supplied = null;
        } else if (is<QuotingArguments>(data)) {
            this.inputs = data.inputs;
            this.supplied = data.supplied;
        } else if (is<Call>(data)) {
            this.inputs = data.inputs;
            this.supplied = data.typeArguments;
        } else {
            this.inputs = is<Siblings>(data) ? data : data.inputs;
            this.supplied = null;
        }
        this.checked = checked;
    }

    acknowledged(): boolean { return !this.node.same(this.call); }

    // The same call when it is known which arguments are for `ast` parameters.
    quoting(bindings: Bindings, like: DeclarationId): Invocation {
        const data = new QuotingArguments(this.inputs, this.supplied, like, bindings.quotedCount(like));
        return new Invocation(this.node, this.call, data, this.checked, this.expected);
    }

    callee(syntax: Syntax): NodeId { return syntax.child(this.call, 0); }

    // The arguments that a signature has a parameter for.
    count(): uint32 { return this.inputs.count - this.quoted; }

    argument(bindings: Bindings, position: uint32): NodeId {
        const like = this.like;
        return this.written(bindings.syntax(), like === null ? position : bindings.writtenSlot(like, position));
    }

    // The argument for an `ast` parameter.
    quotedArgument(bindings: Bindings, index: uint32): NodeId {
        if (this.like === null) throw new Error("Expected an ast parameter");
        return this.written(bindings.syntax(), bindings.quotedSlot(this.like, index));
    }

    // In `f(...list)` the argument is the list.
    written(syntax: Syntax, slot: uint32): NodeId {
        const node = syntax.child(this.call, this.inputs.first + slot);
        const data = syntax.production(node);
        return is<Spread>(data) ? data.operand.of(node) : node;
    }

    // `...list`, which is the last argument, or null.
    private spread(syntax: Syntax): NodeId | null {
        if (this.inputs.count === 0) return null;
        const last = syntax.child(this.call, this.inputs.first + this.inputs.count - 1);
        return is<Spread>(syntax.production(last)) ? last : null;
    }

    spreads(syntax: Syntax): boolean { return this.spread(syntax) !== null; }

    // Reports `...list` for something that has no input for it.
    refusesSpread(syntax: Syntax, site: NodeId | null, reports: mut<Reports>): boolean {
        const spread = this.spread(syntax);
        if (spread === null) return false;
        reports.report(misplacedSpread(syntax, spread, site, noRest));
        return true;
    }

    // The position in the signature from which on the arguments are the elements of one array. Null if the function has no input
    // for the remaining arguments, or if the call gives it an array.
    gathered(bindings: Bindings, id: DeclarationId): uint32 | null { return this.spreads(bindings.syntax()) ? null : bindings.restSlot(id); }

    parameterSlot(bindings: Bindings, id: DeclarationId, position: uint32): uint32 {
        const rest = this.gathered(bindings, id);
        return rest !== null && position > rest ? rest : position;
    }

    parameter(bindings: Bindings, id: DeclarationId, position: uint32): NodeId {
        return bindings.inputNode(bindings.definition(id), this.parameterSlot(bindings, id, position));
    }

    // What the parameter wants for the argument at this position. For a remaining argument it is an element of the array.
    place(context: Context, target: DeclaredCall | PartialCall | OpenCall, position: uint32): Destination {
        const id = is<DeclaredCall>(target) ? target.target.declaration : is<PartialCall>(target) ? target.callee.declaration : target.declaration;
        const rest = this.gathered(context.bindings, id);
        const slot = this.parameterSlot(context.bindings, id, position);
        const input = is<PartialCall>(target) ? Destination.parameter(target.input(context, slot), this.parameter(context.bindings, id, slot))
            : is<DeclaredCall>(target) ? target.input(context, slot) : target.input(context, slot);
        return rest !== null && slot === rest ? input.element(context.headers.types()) : input;
    }

    // Where a value stands that a function gets. The array of the remaining arguments stands at the call.
    site(bindings: Bindings, id: DeclarationId, position: uint32): NodeId {
        const rest = this.gathered(bindings, id);
        return rest !== null && rest === position ? this.call : this.argument(bindings, position);
    }

    // The position in the signature of the argument at this place, or null if it is for an `ast` parameter.
    signed(bindings: Bindings, slot: uint32): uint32 | null { return this.like === null ? slot : bindings.signedSlot(this.like, slot); }

    // Whether the function has its `ast` parameters where the call has the arrows for them.
    suits(bindings: Bindings, id: DeclarationId): boolean {
        if (bindings.quotedCount(id) !== this.quoted) return false;
        const like = this.like;
        if (like === null) return true;
        for (let index: uint32 = 0; index < this.quoted; index += 1) {
            if (bindings.quotedSlot(id, index) !== bindings.quotedSlot(like, index)) return false;
        }
        return true;
    }

    private runtimeArity(syntax: Syntax, site: NodeId, expected: uint32, reports: mut<Reports>): boolean {
        if (this.refusesSpread(syntax, site, reports)) return false;
        const count = this.inputs.count;
        if (count !== expected) {
            reports.report(Finding.difference(issueCALL02, syntax.span(this.call), syntax.span(site), expected, count));
            return false;
        }
        return true;
    }

    // What is wrong with the number of the arguments for this function, or null.
    miscounted(bindings: Bindings, id: DeclarationId): Finding | null {
        const syntax = bindings.syntax();
        const list = parameters(syntax, bindings.definition(id));
        const count: uint32 = list === null ? 0 : list.count;
        const given = this.inputs.count;
        const rest = bindings.restSlot(id) !== null;
        const name = bindings.nameNode(id);
        const spread = this.spread(syntax);
        if (spread !== null && (!rest || given > count)) return misplacedSpread(syntax, spread, name, rest ? oneArray : noRest);
        const open = rest && spread === null;
        if (open ? given + 1 >= count : given === count) return null;
        return Finding.difference(issueCALL02, syntax.span(this.call), syntax.span(name), open ? count - 1 : count, given);
    }

    private counts(bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        const finding = this.miscounted(bindings, id);
        if (finding === null) return true;
        reports.report(move(finding));
        return false;
    }

    arity(syntax: Syntax, site: NodeId, expected: uint32, reports: mut<Reports>): boolean {
        return this.runtimeArity(syntax, site, expected, reports) && this.noTypeArguments(syntax, site, reports);
    }

    // `replace(place, value)`, whose type can be written: `replace<T>(place, value)`.
    replacing(syntax: Syntax, site: NodeId, reports: mut<Reports>): boolean {
        if (!this.runtimeArity(syntax, site, 2, reports)) return false;
        const supplied = this.supplied;
        if (supplied === null) return true;
        const list = supplied.of(this.call);
        const count = syntax.childCount(list);
        if (count === 1) return true;
        reports.report(Finding.difference(issueSIG03, syntax.span(list), syntax.span(site), 1, count));
        return false;
    }

    // The first written type argument, or null.
    typeArgument(syntax: Syntax): NodeId | null { return this.supplied === null ? null : syntax.child(this.supplied.of(this.call), 0); }

    private noTypeArguments(syntax: Syntax, site: NodeId, reports: mut<Reports>): boolean {
        const supplied = this.supplied;
        if (supplied === null) return true;
        const list = supplied.of(this.call);
        reports.report(Finding.difference(issueSIG03, syntax.span(list), syntax.span(site), 0, syntax.childCount(list)));
        return false;
    }

    declared(context: mut<Context>, id: DeclarationId, receiver: Receiver | null, constructed: TypeId | null,
        reports: mut<Reports>): DeclaredCall | OpenCall | PartialCall | null {
        const syntax = context.bindings.syntax();
        const definition = context.bindings.definition(id);
        if (context.headers.openResult(id)) return this.open(context, id, receiver, reports);
        const header = context.headers.at(id);
        if (!is<CallableHeader>(header)) {
            const type = context.headers.typeAt(definition);
            if (type === null) {
                context.trials.need(this.call, id, reports);
                return null;
            }
            reports.report(Finding.difference(issueCALL01, syntax.span(this.call), null, "Callable",
                term(context, type)));
            return null;
        }
        if (!this.counts(context.bindings, id, reports)) return null;
        const owner = receiver === null ? constructed ?? declaredOwner(context.bindings, context.headers, id) : receiver.type;
        const bound = receiver === null ? null : receiver.requirement;
        const supplied = this.supplied === null ? null : this.supplied.of(this.call);
        const callee = bound === null ? new Callee(id, owner, header, null, supplied)
            : new Callee(id, owner, requiredHeader(context, bound, header), bound.head, supplied);
        const input = receiver === null ? null : receiver.id;
        const selected = callee.select(context, this.call, input, reports);
        if (selected === null || is<PartialCall>(selected)) return selected;
        const result = constructed ?? context.headers.types().resultType(selected.header.signature);
        return new DeclaredCall(selected, result, input);
    }

    // As `declared`, for a candidate. It ends the check if the result is not known.
    candidate(context: mut<Context>, id: DeclarationId, receiver: Receiver | null, constructed: TypeId | null,
        reports: mut<Reports>): DeclaredCall | PartialCall | null {
        const call = this.declared(context, id, receiver, constructed, reports);
        if (!is<OpenCall>(call)) return call;
        context.trials.need(this.call, id, reports);
        return null;
    }

    // A call that its inputs exclude does not ask for the result.
    private open(context: mut<Context>, id: DeclarationId, receiver: Receiver | null, reports: mut<Reports>): OpenCall | null {
        const syntax = context.bindings.syntax();
        const definition = context.bindings.definition(id);
        const inputs = parameters(syntax, definition);
        const count: uint32 = inputs === null ? 0 : inputs.count;
        if (!this.counts(context.bindings, id, reports)) return null;
        const supplied = this.supplied === null ? null : this.supplied.of(this.call);
        if (supplied !== null && !new WrittenArguments(id, supplied, 0).admitted(context, reports)) return null;
        if (typeParameterCount(syntax, definition) !== 0) {
            context.trials.need(this.call, id, reports);
            return null;
        }
        const owner = receiver === null ? null : receiver.type;
        const site = syntax.span(this.call);
        const projection = new Application(id, owner).bind(context.headers, new IdList<TypeRow>(), site, reports);
        if (projection === null) return null;
        let items = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < count - context.bindings.quotedCount(id); i += 1) {
            const input = context.headers.parameter(id, i);
            const type = projection.project(context.headers, input.type, site, reports);
            if (type === null) return null;
            items.append(type);
        }
        return new OpenCall(id, context.headers.editTypes().list(items));
    }

    // One of the functions, methods or constructors with one name. Also a single one is a choice if the target has left out
    // others.
    chosen(context: mut<Context>, family: Family, receiver: Receiver | null, constructed: TypeId | null,
        reports: mut<Reports>): Overloads | DeclaredCall | OpenCall | PartialCall | null {
        const missing = leftOut(context.bindings, family.first);
        if (family.count() === 1 && missing === null) {
            return this.declared(context, family.first, receiver, constructed, reports);
        }
        return new Overloads(family, null, receiver, constructed, new LeftOut(missing, null));
    }

    // The callee is a value that has been evaluated.
    through(context: Context, rows: TypedRows, callee: NodeId, id: ExpressionId, reports: mut<Reports>): FunctionValue | null {
        const value = rows.expressions.at(id);
        if (is<Faulty>(value.meaning)) return null;
        const syntax = context.bindings.syntax();
        const types = context.headers.types();
        if (!isFunction(context, value.type)) {
            reports.report(Finding.difference(issueCALL01, syntax.span(callee), null, "Callable", term(context, value.type)));
            return null;
        }
        if (!this.arity(syntax, callee, types.parameterCount(value.type), reports)) return null;
        return new FunctionValue(id, value.type);
    }

    factory(context: mut<Context>, callee: NodeId, reports: mut<Reports>): Collection | null {
        const syntax = context.bindings.syntax();
        const list = this.supplied === null ? null : this.supplied.of(this.call);
        if (this.count() !== 1) {
            reports.report(Finding.difference(issueCALL02, syntax.span(this.call), syntax.span(callee), 1, this.count()));
            return null;
        }
        return factory(context, this.call, callee, list, reports);
    }

    construct(context: mut<Context>, rows: TypedRows, data: Construct, reports: mut<Reports>): Construction | null {
        const syntax = context.bindings.syntax();
        const target = data.target.of(this.call);
        if (is<ArrayType>(syntax.production(target))) return zeros(context, this.call, target, this.count(), reports);
        const name = syntax.child(target, 0);
        const value = context.bindings.requireValue(name, reports);
        if (value === null) return null;
        if (is<CoreDeclaration>(value) && value.isIndex()) {
            reports.report(Finding.expectedName(issueCALL05, syntax.span(name), null, "Constructor", spelling(syntax, name)));
            return null;
        }
        if (is<CoreDeclaration>(value) && value.denotes(libraryError)) return this.error(context, target, reports);
        if (is<CoreDeclaration>(value) && value.denotes(libraryRegExp)) return this.pattern(context, target, reports);
        if (is<CoreDeclaration>(value) && creates(value)) return this.resource(context, target, value, reports);
        const source = classNamed(context, value);
        if (source === null) {
            const related = named(context, rows, value);
            reports.report(Finding.expectedName(issueCALL05, syntax.span(name), related, "Constructor", spelling(syntax, name)));
            return null;
        }
        const owner = source.owner;
        if (source.closed && !typed(syntax, target, 0, reports)) return null;
        const type = source.closed ? source.type : constructed(context, owner, source.type, target, reports);
        if (type === null) return null;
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
        if (!this.arity(context.bindings.syntax(), context.bindings.nameNode(owner), 0, reports)) return null;
        return new DefaultObject(type);
    }

    private error(context: mut<Context>, target: NodeId, reports: mut<Reports>): NewError | null {
        const syntax = context.bindings.syntax();
        if (!typed(syntax, target, 0, reports)) return null;
        if (!this.arity(syntax, target, 1, reports)) return null;
        return NewError.select(context);
    }

    private pattern(context: mut<Context>, target: NodeId, reports: mut<Reports>): ResourceUse | null {
        const syntax = context.bindings.syntax();
        if (!typed(syntax, target, 0, reports)) return null;
        // The flags can be left out.
        return this.arity(syntax, target, this.count() === 2 ? 2 : 1, reports) ? ResourceUse.pattern(context) : null;
    }

    private resource(context: mut<Context>, target: NodeId, value: CoreDeclaration, reports: mut<Reports>): ResourceUse | null {
        const syntax = context.bindings.syntax();
        if (!typed(syntax, target, value.arity(), reports)) return null;
        const empty = hasEntries(libraryKind(value));
        if (!this.arity(syntax, target, empty ? 0 : 1, reports)) return null;
        if (empty) return ResourceUse.collection(context, target, value, reports);
        return ResourceUse.construct(context, target, value, reports);
    }

    // A member of a library type. Only one that gives a number type has a type argument.
    member(context: mut<Context>, rows: TypedRows, callee: NodeId, target: ResourceMember, reports: mut<Reports>): ResourceUse | null {
        const syntax = context.bindings.syntax();
        const count = target.offer.form.expects(this.count());
        const counted = target.offer.result.shape.same(shapeNumber);
        if ((!counted && !this.noTypeArguments(syntax, callee, reports)) || !this.runtimeArity(syntax, callee, count, reports)) return null;
        if (!counted) return ResourceUse.member(context, rows, target, reports);
        const number = numberNamed(context, callee, this.supplied === null ? null : this.supplied.of(this.call), reports);
        return number === null ? null : ResourceUse.counted(context, rows, target, number, reports);
    }

    // A member of a type name, such as `int32.parse`.
    named(context: mut<Context>, owner: CoreDeclaration, name: NodeId, reports: mut<Reports>): ResourceUse | Wrapping | null {
        const syntax = context.bindings.syntax();
        if (owner.denotes(libraryUnknown)) {
            const wrapping = Wrapping.select(context, name, reports);
            return wrapping !== null && this.arity(syntax, name, 1, reports) ? wrapping : null;
        }
        const offer = namedOffer(context, owner, name, reports);
        if (offer === null || !this.arity(syntax, name, offer.form.expects(this.count()), reports)) return null;
        return ResourceUse.named(context, owner, offer, name, reports);
    }

    select(context: mut<Context>, callee: NodeId, reports: mut<Reports>): Selection | null {
        const syntax = context.bindings.syntax();
        const name = ungroup(syntax, callee);
        const value = context.bindings.requireValue(name, reports);
        if (value === null) return null;
        if (is<Family>(value)) {
            return this.chosen(context, value, null, null, reports);
        }
        if (is<CoreDeclaration>(value)) {
            if (!called(value)) {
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
                return Pattern.select(context, callee, list === null ? null : list.of(this.call), value.isShapeOperation(), reports);
            }
            if (value.isMoveOperation() || value.isCopyOperation()) {
                if (!this.arity(syntax, callee, 1, reports)) return null;
                return new Explicit(this.call, callee, this.argument(context.bindings, 0), value.isMoveOperation());
            }
            if (!this.arity(syntax, callee, 1, reports)) return null;
            if (value.isCharacter()) return new CharacterCall(this.call);
            if (value.isOverflowScope()) return new CheckedCall();
            return new ScalarCall(this.call, callee, scalarDomain(value), this.checked);
        }
        throw new Error("Expected a declared function");
    }
}

// An operator that a class declares. An operand is null while it waits for the choice.
export class OperatorUse implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly checked: boolean;
    readonly overloads: Overloads;
    readonly left: ExpressionId | null;
    readonly right: ExpressionId | null;

    constructor(node: NodeId, checked: boolean, overloads: Overloads, left: ExpressionId | null, right: ExpressionId | null) {
        this.node = node;
        this.checked = checked;
        this.overloads = overloads;
        this.left = left;
        this.right = right;
    }

    invocation(): Invocation { return new Invocation(this.node, this.node, this, this.checked, null); }
}
