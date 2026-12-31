import { reduce } from "../../signatures/relations/reduction.js";
import { appliedPromise, Proven, Question as ProofQuestion, prove } from "../../signatures/relations/conditions.js";
import { arbitraryApplication, checkArgument, independent } from "../../signatures/relations/constructor-bounds.js";
import type { Environment } from "../../types/rows/environments.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { chargeCandidate } from "../../diagnostics/dimensions.js";
import {
    StaticInput,
    ConstructorInput,
    ConditionInput,
    type Subject,
    type ScopeId,
    subjectOf,
    subjectScope,
    subjectType,
} from "../../types/formation/bounds.js";
import { IdList } from "../../base/identity/list.js";
import {
    issueBOUND01,
    issueKIND02,
    issueKIND03,
    issueKIND01,
    issueSIG03,
    issueCALL02,
    issueCALL03,
} from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { omissions } from "../../signatures/inputs/kinds.js";
import { typeParameterCount, typeParameters, parameters } from "../../names/bindings/inputs.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { Filled } from "../../signatures/contracts/applications.js";
import { type CallableHeader, ClassHeader } from "../../signatures/types/publication.js";
import { Application, Specialization } from "../../signatures/headers/specialize.js";
import type { Span } from "../../source/span.js";
import { Routine } from "../../syntax/nodes/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { kindNominal, kindVariable, kindVoid } from "../../types/domains/domains.js";
import { sized } from "../../types/relations/requirements.js";
import {
    ClassType,
    Claim,
    Either,
    Together,
    conditionTerms,
    ConstructorType,
    noArguments,
    sameTypeId,
    type TypeId,
    type TypeList,
    type TypeRow,
    type TypeRange,
    Variable,
} from "../../types/rows/type-rows.js";
import type { ExpressionId } from "../rows/expressions.js";
import type { Context } from "../context/context.js";
import { argumentStart, writtenType } from "./static.js";
import { Selected, Requirement } from "../rows/targets.js";
import { BinderValue, ClassValue, type ValueBinding } from "../../names/declarations/symbol.js";
import { Advice } from "../../diagnostics/detail.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Siblings } from "../../syntax/nodes/children.js";
import { Spread } from "../../syntax/nodes/expression.js";

export class Argument implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    private readonly index: uint32;

    constructor(declaration: DeclarationId, index: uint32) {
        this.declaration = declaration;
        this.index = index;
    }

    check(context: mut<Context>, actual: TypeId, site: NodeId, binder: NodeId, reports: mut<Reports>): TypeId | null {
        const types = context.headers.types();
        const input = types.bounds.domain(this.declaration, this.index);
        const domain = is<StaticInput>(input) ? input.domain : null;
        const syntax = context.bindings.syntax();
        if (!sized(types, actual, reports, syntax.span(site))) {
            return null;
        }
        if (types.kind(actual).same(kindVoid)) {
            const reason = context.headers.valueRequirement(this.declaration, this.index);
            if (reason !== null) {
                reports.report(reason.missing(syntax.span(site)));
                return null;
            }
        }
        const arity: uint32 = is<ConstructorInput>(input) ? input.entries.count : 0;
        const found = types.constructorArity(actual);
        if (arity !== found) {
            reports.report(Finding.difference(issueKIND02, syntax.span(site), syntax.span(binder), arity, found));
            return null;
        }
        if (arity !== 0) {
            return actual;
        }
        if (is<ConditionInput>(input) !== types.condition(actual)) {
            reports.report(Finding.plain(issueKIND01, syntax.span(site), syntax.span(binder)));
            return null;
        }
        if (!sameTypeId(domain, types.staticDomain(actual))) {
            reports.report(Finding.plain(issueKIND03, syntax.span(site), syntax.span(binder)));
            return null;
        }
        return actual;
    }
}

// A class head starts with its name. A call's type argument list starts with the first argument.
export class WrittenArguments implements ImplicitlyCopyable {
    private readonly declaration: DeclarationId;
    private readonly supplied: NodeId;
    private readonly constructing: boolean;

    constructor(declaration: DeclarationId, supplied: NodeId, constructing: boolean) {
        this.declaration = declaration;
        this.supplied = supplied;
        this.constructing = constructing;
    }

    // Whether the declaration has a parameter for each argument. A call can leave out the last ones, and a class those with a default.
    admitted(context: Context, reports: mut<Reports>): boolean {
        const syntax = context.bindings.syntax();
        const expected = typeParameterCount(syntax, context.bindings.definition(this.declaration));
        const first: uint32 = this.constructing ? 1 : argumentStart(syntax, this.supplied);
        const count = syntax.childCount(this.supplied) - first;
        if (count <= expected) {
            return true;
        }
        const declared = syntax.span(context.bindings.nameNode(this.declaration));
        reports.report(Finding.difference(issueSIG03, syntax.span(this.supplied), declared, expected, count));
        return false;
    }

    private argument(
        context: mut<Context>,
        index: uint32,
        site: NodeId,
        binder: NodeId,
        reports: mut<Reports>,
    ): TypeId | null {
        const input = context.headers.types().bounds.domain(this.declaration, index);
        const domain = is<StaticInput>(input) ? input.domain : null;
        const constructor = is<ConstructorInput>(input)
            ? context.headers.constructorNamed(context.bindings, site, reports)
            : null;
        const actual = constructor ?? writtenType(context, site, binder, domain, reports);
        if (actual === null) {
            return null;
        }
        const trial = context.trials.scalar;
        const supplied = trial === null ? null : trial.supplied;
        const member =
            trial !== null && supplied !== null && supplied.same(this.supplied)
                ? trial.member(context.headers.types(), actual)
                : actual;
        return new Argument(this.declaration, index).check(context, member, site, binder, reports);
    }

    read(context: mut<Context>, reports: mut<Reports>): IdList<TypeRow> | null {
        if (!this.admitted(context, reports)) {
            return null;
        }
        const syntax = context.bindings.syntax();
        const parameters = typeParameters(syntax, context.bindings.definition(this.declaration));
        const first: uint32 = this.constructing ? 1 : argumentStart(syntax, this.supplied);
        const count = syntax.childCount(this.supplied) - first;
        let actuals = new IdList<TypeRow>();
        if (parameters !== null) {
            for (let slot: uint32 = 0; slot < count; slot += 1) {
                const node = context.bindings.syntax().child(this.supplied, slot + first);
                const binder = context.bindings.syntax().child(parameters, slot);
                const type = this.argument(context, slot, node, binder, reports);
                if (type === null) {
                    return null;
                }
                actuals.append(type);
            }
        }
        if (!this.constructing) {
            return move(actuals);
        }
        const site = context.bindings.syntax().span(this.supplied);
        const inputs = omissions(context.bindings.syntax(), this.declaration);
        if (!context.headers.complete(inputs, actuals, reports, site)) {
            return null;
        }
        const scope = context.headers.bind(this.declaration, actuals, reports, site);
        if (scope === null) {
            return null;
        }
        const before = reports.findingCount();
        for (let i: uint32 = 0; i < scope.count; i += 1) {
            const origin = i < count ? context.bindings.syntax().child(this.supplied, i + first) : this.supplied;
            const filled = Filled.at(context.headers.types(), scope, null, i);
            if (
                !checkArgument(context.bindings, context.headers, filled, origin, reports) ||
                reports.findingCount() !== before
            ) {
                return null;
            }
        }
        return move(actuals);
    }
}

export function constructed(
    context: mut<Context>,
    id: DeclarationId,
    type: TypeId,
    target: NodeId,
    reports: mut<Reports>,
): TypeId | null {
    const syntax = context.bindings.syntax();
    if (syntax.childCount(target) === 1 && !context.headers.types().open(type)) {
        return type;
    }
    const actuals = new WrittenArguments(id, target, true).read(context, reports);
    if (actuals === null) {
        return null;
    }
    const site = context.bindings.syntax().span(target);
    const projection = new Application(id, null).bind(context.headers, actuals, site, reports);
    return projection === null ? null : projection.project(context.headers, type, site, reports);
}

export function aliasArguments(
    context: mut<Context>,
    owner: DeclarationId,
    supplied: NodeId | null,
    node: NodeId,
    reports: mut<Reports>,
): TypeList | null {
    const syntax = context.bindings.syntax();
    const defaults = omissions(syntax, owner);
    const site = syntax.span(node);
    let actuals =
        supplied === null ? new IdList<TypeRow>() : new WrittenArguments(owner, supplied, false).read(context, reports);
    if (actuals === null || !context.headers.complete(defaults, actuals, reports, site)) {
        return null;
    }
    return move(actuals);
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
    if (type !== null && is<ClassType>(shape)) {
        return new NamedClass(shape.declaration, type, true);
    }
    const owner = is<ClassValue>(value) ? value.owner : is<ConstructorType>(shape) ? shape.declaration : null;
    if (owner === null) {
        return null;
    }
    const header = context.headers.at(owner);
    if (!is<ClassHeader>(header)) {
        throw new Error("Missing class header");
    }
    return new NamedClass(owner, header.type, false);
}

// One projected predicate on a parameter of the candidate.
export class BoundPattern implements ImplicitlyCopyable {
    readonly slot: uint32;
    readonly pattern: TypeId;

    constructor(slot: uint32, pattern: TypeId) {
        this.slot = slot;
        this.pattern = pattern;
    }
}

export class Projection implements ImplicitlyCopyable {
    readonly subject: Subject;
    readonly predicate: TypeId;
    readonly captures: TypeRange;
    readonly site: NodeId;

    constructor(subject: Subject, predicate: TypeId, captures: TypeRange, site: NodeId) {
        this.subject = subject;
        this.predicate = predicate;
        this.captures = captures;
        this.site = site;
    }
}

export function checkInput(context: mut<Context>, request: Projection, reports: mut<Reports>): TypeRange | null {
    const scoped = context.headers.subjectAt(context.bindings, request.site, request.subject);
    const mark = context.headers.claimMark();
    const span = context.bindings.syntax().span(request.site);
    const actual = reduce(context.bindings, context.headers, scoped, span, reports);
    let result: TypeRange | null = null;
    if (actual !== null) {
        const subject = subjectOf(subjectScope(scoped), actual);
        const input = new ProofQuestion(subject, request.predicate, request.captures, request.site);
        const answer = prove(context.bindings, context.headers, input, reports);
        if (is<Proven>(answer) && answer.bindings.count === request.captures.count) {
            result = answer.bindings;
        }
    }
    context.headers.rewindClaims(mark);
    return result;
}

// Find member names only in claims exposed by the lexical or observed
// subject. An occurrence in a disjunction still has to follow from every
// branch. Proof remains the sole owner of that decision.
export function memberClaims(context: mut<Context>, subject: Subject, site: NodeId, reports: mut<Reports>): TypeList {
    const type = subjectType(subject);
    const applied = arbitraryApplication(context.headers.editTypes(), type);
    const selectedSubject: Subject = type.same(applied) ? subject : context.declared(applied);
    let result = new IdList<TypeRow>();
    let pending = new IdList<TypeRow>();
    let seen = new PairIndex();
    const span = context.bindings.syntax().span(site);
    const promise = appliedPromise(context.headers, subjectType(selectedSubject), span, reports);
    if (promise !== null) {
        pending.append(promise);
    }
    const count = rowCount(context.headers.types().bounds.conditions(selectedSubject));
    for (let end = count; end > 0; end -= 1) {
        const term: TypeId = rowAt(context.headers.types().bounds.conditions(selectedSubject), end - 1).predicate;
        pending.append(term);
    }
    while (pending.count() !== 0) {
        const term = pending.pop();
        if (seen.insert(term.position, 0, 0) !== null) {
            continue;
        }
        if (!reports.admitWork(chargeCandidate, 1, span)) {
            break;
        }
        const shape = context.headers.types().at(term).shape;
        if (is<Together | Either>(shape)) {
            const parts = conditionTerms(shape);
            for (let end = parts.count; end > 0; end -= 1) {
                pending.append(context.headers.types().argument(parts, end - 1));
            }
        } else if (is<Claim>(shape)) {
            const contract: TypeId = shape.contract;
            const mark = context.headers.claimMark();
            const request = new ProofQuestion(selectedSubject, term, noArguments, site);
            const answer = prove(context.bindings, context.headers, request, reports);
            context.headers.rewindClaims(mark);
            if (is<Proven>(answer)) {
                result.append(contract);
            }
        }
    }
    return move(result);
}

function contractScope(context: mut<Context>, contract: TypeId, receiver: TypeId | null): Environment {
    const types = context.headers.types();
    const owner = types.nominalOwner(contract);
    let inputs = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < types.argumentCount(contract); i += 1) {
        inputs.append(types.argument(contract, i));
    }
    return context.headers.editTypes().environment(owner, inputs, receiver);
}

export function projectMember(
    context: mut<Context>,
    receiver: TypeId,
    contract: TypeId,
    method: DeclarationId,
    reports: mut<Reports>,
): Requirement | null {
    const header = context.headers.at(method);
    if (!is<CallableHeader>(header)) {
        return null;
    }
    const signature: TypeId = header.signature;
    const applied = arbitraryApplication(context.headers.editTypes(), receiver);
    const scope = contractScope(context, contract, applied);
    const syntax = context.bindings.syntax();
    const span = syntax.span(context.bindings.definition(method));
    const type = context.headers.project(scope, signature, reports, span);
    if (
        type === null ||
        (!receiver.same(applied) && !independent(context.headers.types(), receiver, type, span, reports))
    ) {
        return null;
    }
    return new Requirement(contract, method, type);
}

export class Inferred implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly scope: ScopeId | null;

    constructor(site: NodeId, scope: ScopeId | null) {
        this.site = site;
        this.scope = scope;
    }
}

// The name belongs to the declaration. The arguments and receiver belong to this use.
export class Callee implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly owner: TypeId | null;
    readonly header: CallableHeader;
    readonly bound: TypeId | null;

    private readonly supplied: NodeId | null;

    constructor(
        declaration: DeclarationId,
        owner: TypeId | null,
        header: CallableHeader,
        bound: TypeId | null,
        supplied: NodeId | null,
    ) {
        this.supplied = supplied;
        this.bound = bound;
        this.declaration = declaration;
        this.owner = owner;
        this.header = header;
    }

    select(
        context: mut<Context>,
        node: NodeId,
        receiver: ExpressionId | null,
        reports: mut<Reports>,
    ): Selected | PartialCall | null {
        const id = this.declaration;
        const supplied = this.supplied;
        const count = typeParameterCount(context.bindings.syntax(), context.bindings.definition(id));
        const owner = this.owner;
        const types = context.headers.types();
        // The contract of an external operation depends on the arguments of its class, also if its signature does not name them.
        const applied =
            owner !== null &&
            (types.open(this.header.signature) || (this.header.external !== null && types.argumentCount(owner) !== 0));
        if (supplied === null && count === 0 && !applied) {
            return new Selected(id, this.owner, noArguments, this.header, this.bound);
        }
        let actuals =
            supplied === null
                ? new IdList<TypeRow>()
                : new WrittenArguments(id, supplied, false).read(context, reports);
        if (actuals === null) {
            return null;
        }
        const written = actuals.count();
        for (let slot = written; slot < count; slot += 1) {
            actuals.append(context.headers.editTypes().asked(id, slot));
        }
        if (receiver !== null && count !== 0 && !this.matchOwner(context, node, actuals, written, reports)) {
            return null;
        }
        const projected = this.apply(context, node, actuals, null, reports);
        if (projected === null || written === count) {
            return projected;
        }
        return new PartialCall(this, projected, written, receiver, false);
    }

    // Fix method variables from the actual class before projecting any other input.
    private matchOwner(
        context: Context,
        node: NodeId,
        actuals: mut<TypeList>,
        written: uint32,
        reports: mut<Reports>,
    ): boolean {
        const definition = context.bindings.definition(this.declaration);
        const syntax = context.bindings.syntax();
        const method = syntax.production(definition);
        if (!is<Routine>(method) || method.parameters.receiver === null || this.bound !== null) {
            return true;
        }
        const site = method.parameters.receiver.of(definition);
        const pattern = context.headers.typeAt(site);
        const owner = this.owner;
        const types = context.headers.types();
        if (pattern === null || owner === null || !types.kind(pattern).same(kindNominal)) {
            return true;
        }
        for (let i: uint32 = 0; i < types.argumentCount(pattern); i += 1) {
            const term = types.argument(pattern, i);
            if (!types.kind(term).same(kindVariable)) {
                continue;
            }
            const variable = types.variable(term);
            if (!variable.declaration.same(this.declaration)) {
                continue;
            }
            const slot = variable.position;
            const argument = types.argument(owner, i);
            const previous = actuals.at(slot);
            const shape = types.at(previous).shape;
            if (slot >= written && is<Variable>(shape) && shape.asked) {
                actuals.replace(slot, argument);
            } else if (!previous.same(argument)) {
                const supplied = this.supplied;
                const wrong =
                    supplied !== null && slot < written
                        ? syntax.child(supplied, slot + argumentStart(syntax, supplied))
                        : node;
                reports.report(Finding.plain(issueBOUND01, syntax.span(wrong), syntax.span(site)));
                return false;
            }
        }
        return true;
    }

    private bounds(
        context: mut<Context>,
        projection: Specialization,
        inferred: List<Inferred> | null,
        reports: mut<Reports>,
    ): boolean {
        const scope = projection.callable;
        if (scope === null) {
            return true;
        }
        const supplied = this.supplied;
        const first: uint32 = supplied === null ? 0 : argumentStart(context.bindings.syntax(), supplied);
        const written: uint32 = supplied === null ? 0 : context.bindings.syntax().childCount(supplied) - first;
        if (inferred === null && written < scope.count) {
            return true;
        }
        const enclosing = this.bound === null ? projection.enclosing : contractScope(context, this.bound, this.owner);
        for (let i: uint32 = 0; i < scope.count; i += 1) {
            const origin: Inferred | null = inferred !== null && i >= written ? rowAt(inferred, i - written) : null;
            const node =
                origin !== null
                    ? origin.site
                    : supplied === null
                      ? null
                      : context.bindings.syntax().child(supplied, i + first);
            if (node === null) {
                throw new Error("Missing origin of a type argument");
            }
            const plain = Filled.at(context.headers.types(), scope, enclosing, i);
            const filled =
                origin === null || origin.scope === null
                    ? plain
                    : new Filled(plain.parameter, subjectOf(origin.scope, subjectType(plain.actual)), scope, enclosing);
            const before = reports.findingCount();
            if (
                !checkArgument(context.bindings, context.headers, filled, node, reports) ||
                reports.stopped() ||
                (!context.trials.ranking && reports.findingCount() !== before)
            ) {
                return false;
            }
        }
        return true;
    }

    private specialized(
        context: mut<Context>,
        actuals: TypeList,
        site: Span,
        reports: mut<Reports>,
    ): Specialization | null {
        return new Application(this.declaration, this.bound === null ? this.owner : null).bind(
            context.headers,
            actuals,
            site,
            reports,
        );
    }

    // Keep closed equalities too. They can determine an omitted argument.
    bounded(context: mut<Context>, actuals: TypeList, site: Span, reports: mut<Reports>): List<BoundPattern> {
        let found = createList<BoundPattern>();
        const projection = this.specialized(context, actuals, site, reports);
        if (projection === null) {
            return move(found);
        }
        const head = this.bound;
        const scope =
            head === null
                ? projection
                : new Specialization(contractScope(context, head, this.owner), projection.callable, null);
        for (let slot: uint32 = 0; slot < actuals.count(); slot += 1) {
            const parameter = context.headers.editTypes().parameter(this.declaration, slot);
            const count = rowCount(context.headers.types().bounds.conditions(parameter));
            for (let i: uint32 = 0; i < count; i += 1) {
                const bound: TypeId = rowAt(context.headers.types().bounds.conditions(parameter), i).predicate;
                const projected = scope.project(context.headers, bound, site, reports);
                if (projected === null) {
                    return move(found);
                }
                const subject = context.declared(projected);
                const normalized = reduce(context.bindings, context.headers, subject, site, reports);
                if (normalized === null) {
                    return move(found);
                }
                appendRow(found, new BoundPattern(slot, normalized));
            }
        }
        return move(found);
    }

    apply(
        context: mut<Context>,
        node: NodeId,
        actuals: TypeList,
        inferred: List<Inferred> | null,
        reports: mut<Reports>,
    ): Selected | null {
        const site = context.bindings.syntax().span(node);
        const projection = this.specialized(context, actuals, site, reports);
        if (projection === null || !this.bounds(context, projection, inferred, reports)) {
            return null;
        }
        const signature = projection.signature(context.bindings, context.headers, this.header, site, reports);
        if (signature === null) {
            return null;
        }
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

    // Project all declared conditions into this trial.
    bounds(context: mut<Context>, node: NodeId, reports: mut<Reports>): List<BoundPattern> {
        let actuals = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < this.pattern.actuals.count; i += 1) {
            actuals.append(context.headers.types().argument(this.pattern.actuals, i));
        }
        const site = context.bindings.syntax().span(node);
        return this.callee.bounded(context, actuals, site, reports);
    }

    withClaims(): PartialCall {
        return new PartialCall(this.callee, this.pattern, this.written, this.receiver, true);
    }

    input(context: Context, position: uint32): TypeId {
        return context.headers.types().parameterType(this.pattern.header.signature, position);
    }
}

// The base has already been evaluated when lookup selects a module function.
export class SuppliedReceiver implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly value: ExpressionId;

    constructor(node: NodeId, value: ExpressionId) {
        this.node = node;
        this.value = value;
    }
}

// A call with a supplied receiver, quoted arguments, or both.
export class CallArguments implements ImplicitlyCopyable {
    readonly inputs: Siblings;
    readonly supplied: NodeId | null;
    // A function whose `ast` parameters are at the places of the arrows.
    readonly like: DeclarationId | null;
    readonly base: SuppliedReceiver | null;
    readonly quoted: uint32;

    constructor(
        inputs: Siblings,
        supplied: NodeId | null,
        like: DeclarationId | null,
        quoted: uint32,
        base: SuppliedReceiver | null,
    ) {
        this.base = base;
        this.inputs = inputs;
        this.supplied = supplied;
        this.like = like;
        this.quoted = quoted;
    }
}

const noRest =
    "An array with ... goes only to an input with ..., as in function sum(...values: Slice<int32>). Give the array itself.";
const oneArray =
    "An array with ... gives the whole input, so no other value can stand before it there. Put all of them into one array.";

function misplacedSpread(syntax: Syntax, spread: NodeId, site: NodeId | null, reason: string): Finding {
    return Finding.advised(
        new Advice(issueCALL03.diagnostic, null, null, reason),
        syntax.span(spread),
        site === null ? null : syntax.span(site),
    );
}

// The final slot is the callee for a receiver-only call and can never be a spread.
export function lastSpread(syntax: Syntax, call: NodeId, inputs: Siblings): NodeId | null {
    if (inputs.count === 0) {
        return null;
    }
    const last = syntax.child(call, inputs.first + inputs.count - 1);
    return is<Spread>(syntax.production(last)) ? last : null;
}

export function refuseSpread(
    syntax: Syntax,
    call: NodeId,
    inputs: Siblings,
    site: NodeId | null,
    reports: mut<Reports>,
): boolean {
    const spread = lastSpread(syntax, call, inputs);
    if (spread === null) {
        return false;
    }
    reports.report(misplacedSpread(syntax, spread, site, noRest));
    return true;
}

// What is wrong with the number of the arguments for this function, or null.
export function wrongCount(bindings: Bindings, id: DeclarationId, call: NodeId, inputs: Siblings): Finding | null {
    const syntax = bindings.syntax();
    const list = parameters(syntax, bindings.definition(id));
    const count: uint32 = list === null ? 0 : list.count;
    const given = inputs.count;
    const rest = bindings.restSlot(id) !== null;
    const name = bindings.nameNode(id);
    const spread = lastSpread(syntax, call, inputs);
    if (spread !== null && (!rest || given > count)) {
        return misplacedSpread(syntax, spread, name, rest ? oneArray : noRest);
    }
    const open = rest && spread === null;
    if (open ? given + 1 >= count : given === count) {
        return null;
    }
    return Finding.difference(issueCALL02, syntax.span(call), syntax.span(name), open ? count - 1 : count, given);
}

// The selected overload must quote the same positions as the original choice.
export function sameQuotes(bindings: Bindings, id: DeclarationId, like: DeclarationId | null, count: uint32): boolean {
    if (bindings.quotedCount(id) !== count) {
        return false;
    }
    if (like === null) {
        return true;
    }
    for (let index: uint32 = 0; index < count; index += 1) {
        if (bindings.quotedSlot(id, index) !== bindings.quotedSlot(like, index)) {
            return false;
        }
    }
    return true;
}

export function typeCount(
    syntax: Syntax,
    site: NodeId,
    list: NodeId | null,
    expected: uint32,
    reports: mut<Reports>,
): boolean {
    if (list === null) {
        return true;
    }
    const count = syntax.childCount(list);
    if (expected !== 0 && count === expected) {
        return true;
    }
    reports.report(Finding.difference(issueSIG03, syntax.span(list), syntax.span(site), expected, count));
    return false;
}
