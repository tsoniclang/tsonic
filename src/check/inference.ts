import { Kind, kindApplication, kindCallable, kindInterface, kindNever, kindNominal, kindUnion, kindVariable,
    kindVoid } from "../types/domains.js";
import { is, move, Error, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { type LocalValue } from "../names/symbol.js";
import { legacyArrowResult, legacyDefinitionName, legacyFirstArgument, legacyLocalType, legacyParameter,
    legacyParameterCount, legacyStaticLiteral, legacyTypeArguments, legacyTypeParameters } from "../syntax/legacy.js";
import { IdList } from "../base/id-list.js";
import { chargeCandidate, chargeConformance } from "../diagnostics/dimensions.js";
import { issueBOUND01, issueCALL06, issueKIND02, issueKIND03, issueLOCAL01, issueSIG03 } from "../diagnostics/codes.js";
import type { ThreadUse } from "../signatures/threads.js";
import { namedInput } from "./static-inputs.js";
import type { LocalFlow } from "./locals.js";
import { staticLiteral } from "../signatures/static.js";
import { type DeclarationId } from "../names/declaration.js";
import { sameTypeId, type TypeId, type TypeDomain } from "../base/ids.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";
import { chooseLeft, chooseRight, type Choice } from "../platform/choice.js";
import { appendRow, createList, popRow, replaceRow, rowAt, rowCount, swapRows, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import { permitsThread, permitsTransfer } from "../signatures/contracts.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { type Environment } from "../types/type-rows.js";
import type { Types } from "../types/formation.js";
import type { BodyBuilder } from "./contexts.js";
import type { PendingOperands } from "./literals.js";
import type { MethodSelection } from "./call-actions.js";
import type { PendingArrow } from "./closures.js";

export class Candidate {
    readonly position: uint32;
    readonly signature: TypeId;
    readonly actuals: Environment | null;

    readonly threadUses: List<ThreadUse> | null;

    constructor(position: uint32, signature: TypeId, actuals: Environment | null, uses: owned<List<ThreadUse> | null>) {
        this.threadUses = move(uses);
        this.position = position;
        this.signature = signature;
        this.actuals = actuals;
    }
}

class Equation implements ImplicitlyCopyable {
    readonly formal: TypeId;
    readonly actual: TypeId;

    constructor(formal: TypeId, actual: TypeId) {
        this.formal = formal;
        this.actual = actual;
    }
}

class Solution implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly type: TypeId;
    readonly site: Span;
    readonly defaulted: boolean;

    constructor(position: uint32, type: TypeId, site: Span, defaulted: boolean) {
        this.position = position;
        this.type = type;
        this.site = site;
        this.defaulted = defaulted;
    }
}

class Match {
    seen: PairIndex;
    pending: List<Equation>;
    proposal: Arm | null;

    constructor(proposing: boolean) {
        this.seen = new PairIndex();
        this.pending = createList<Equation>();
        this.proposal = proposing ? new Arm() : null;
    }

    takeProposal(this: owned<Match>): Arm {
        const arm = move(this.proposal);
        this.proposal = null;
        if (arm === null) throw new Error("Missing callable proposal");
        return move(arm);
    }
}

class Arm {
    private assigned: PairIndex;
    private inferred: List<Solution>;
    private deferred: List<Equation> | null;

    constructor() {
        this.assigned = new PairIndex();
        this.inferred = createList<Solution>();
        this.deferred = null;
    }

    propose(this: mut<Arm>, slot: uint32, type: TypeId, site: Span): boolean {
        const previous = this.assigned.insert(slot, 0, rowCount(this.inferred));
        if (previous !== null) return rowAt(this.inferred, previous).type.position === type.position;
        appendRow(this.inferred, new Solution(slot, type, site, false));
        return true;
    }

    defer(this: mut<Arm>, pair: Equation): void {
        if (this.deferred === null) this.deferred = createList<Equation>();
        appendRow(this.deferred, pair);
    }

    // An open subtree can vanish on substitution. Preserve the result
    // mode now and compare the complete callable before accepting the arm.
    result(this: mut<Arm>, types: Types, formal: TypeId, actual: TypeId): boolean {
        if (!types.open(types.resultType(formal))) {
            return types.resultBindingId(formal).index() === types.resultBindingId(actual).index();
        }
        if (!types.resultBinding(formal).access.same(types.resultBinding(actual).access)) return false;
        this.defer(new Equation(formal, actual));
        return true;
    }

    compatible(headers: mut<Headers>, builder: mut<BodyBuilder>, solution: Solutions, reports: mut<Reports>, site: Span): boolean {
        if (this.deferred === null) return true;
        const count = solution.count();
        if (!reports.admitWork(chargeCandidate, count + rowCount(this.deferred), site)) return false;
        let actuals = new IdList<TypeDomain>();
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const row = this.assigned.lookup(slot, 0);
            const fixed = row === null ? solution.at(slot) : rowAt(this.inferred, row).type;
            if (fixed !== null && headers.types().kind(fixed).same(kindVoid) && headers.requirement(solution.owner, slot) !== null) return false;
            actuals.append(fixed ?? headers.editTypes().parameter(solution.owner, slot));
        }
        const context = builder.substitutions.bind(headers.editTypes(), solution.owner, actuals, reports, site);
        if (context === null) return false;
        for (let index: uint32 = 0; index < rowCount(this.deferred); index += 1) {
            const pair = rowAt(this.deferred, index);
            const image = builder.substitutions.project(headers.editTypes(), context, pair.formal, reports, site);
            if (image === null) return false;
            const actual = headers.types().open(pair.actual)
                ? builder.substitutions.project(headers.editTypes(), context, pair.actual, reports, site) : pair.actual;
            if (actual === null || (!headers.types().open(image) && image.position !== actual.position)) return false;
        }
        return true;
    }

    commit(solution: mut<Solutions>, reports: mut<Reports>, site: Span): boolean {
        if (!reports.admitWork(chargeCandidate, rowCount(this.inferred), site)) return false;
        for (let index: uint32 = 0; index < rowCount(this.inferred); index += 1) {
            solution.assign(rowAt(this.inferred, index));
        }
        return true;
    }
}

class Solutions {
    private values: List<Solution | null>;
    private solved: uint32;
    readonly owner: DeclarationId;
    private readonly explicit: uint32;

    constructor(owner: DeclarationId, explicit: uint32, count: uint32) {
        this.values = createList<Solution | null>();
        this.solved = 0;
        this.owner = owner;
        this.explicit = explicit;
        for (let slot: uint32 = 0; slot < count; slot += 1) appendRow<Solution | null>(this.values, null);
    }

    assign(this: mut<Solutions>, row: Solution): void {
        replaceRow<Solution | null>(this.values, row.position, row);
        this.solved += 1;
    }

    at(slot: uint32): TypeId | null {
        const entry = rowAt(this.values, slot);
        return entry === null ? null : entry.type;
    }

    site(slot: uint32): Span {
        const solution = rowAt(this.values, slot);
        if (solution === null) throw new Error("Missing inference site");
        return solution.site;
    }

    fixed(types: Types, arm: TypeId): TypeId | null {
        const variable = types.variable(arm);
        return variable.declaration.position === this.owner.position ? this.at(variable.position) : arm;
    }

    count(): uint32 { return rowCount(this.values); }

    complete(): boolean { return this.solved === rowCount(this.values); }

    progress(): uint32 { return this.solved; }

    matchArrow(this: mut<Solutions>, syntax: Syntax, builder: BodyBuilder, headers: mut<Headers>, formal: TypeId,
        argument: PendingArrow, reports: mut<Reports>, scan: mut<Match>): boolean {
        const arrow = argument.site;
        if (!headers.types().kind(formal).same(kindCallable) || (scan.proposal === null && !headers.types().open(formal))) return true;
        const count = legacyParameterCount(syntax, arrow);
        if (count !== headers.types().parameterCount(formal)) return true;
        if (!reports.admitWork(chargeCandidate, count + 1, syntax.span(arrow))) return false;
        if (scan.proposal !== null) {
            const shape = argument.shape(syntax, builder.bindings, headers, formal, reports);
            if (shape === null || !scan.proposal.result(headers.types(), formal, shape)) return false;
            for (let slot: uint32 = 0; slot < count; slot += 1) {
                if (!headers.types().parameterAccess(formal, slot).same(headers.types().parameterAccess(shape, slot))) return false;
            }
        }
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const parameter = legacyParameter(syntax, arrow, slot);
            if (legacyLocalType(syntax, parameter) === null) continue;
            const actual = headers.typeAt(parameter);
            if (actual === null || !this.match(headers.types(), headers.types().parameterType(formal, slot), actual, syntax.span(parameter), reports, scan)) return false;
        }
        const result = legacyArrowResult(syntax, arrow);
        if (result === null) return true;
        const actual = headers.typeAt(result);
        return actual !== null && this.match(headers.types(), headers.types().resultType(formal), actual, syntax.span(result), reports, scan);
    }

    match(this: mut<Solutions>, types: Types, formal: TypeId, actual: TypeId, site: Span,
        reports: mut<Reports>, scan: mut<Match>): boolean {
        if (scan.proposal === null && types.kind(actual).same(kindNever)) return true;
        appendRow(scan.pending, new Equation(formal, actual));
        while (rowCount(scan.pending) > 0) {
            const pair = popRow(scan.pending);
            const input = pair.formal;
            const value = pair.actual;
            if (!types.open(input)) {
                if (scan.proposal !== null && input.position !== value.position) return false;
                continue;
            }
            const kind = types.kind(input);
            if (kind.same(kindVariable)) {
                const variable = types.variable(input);
                const position = variable.position;
                if (variable.declaration.position !== this.owner.position) {
                    if (scan.proposal !== null && input.position !== value.position) return false;
                    continue;
                }
                if (scan.proposal === null && position < this.explicit) continue;
                const known = this.at(position);
                if (known !== null) {
                    if (known.position !== value.position) return false;
                } else if (scan.proposal === null) this.assign(new Solution(position, value, site, false));
                else if (!scan.proposal.propose(position, value, site)) return false;
                continue;
            }
            if (kind.same(kindUnion)) {
                if (scan.proposal !== null) scan.proposal.defer(pair);
                continue;
            }
            if (!types.kind(value).same(kind)) {
                if (scan.proposal !== null) return false;
                continue;
            }
            if (scan.seen.insert(input.position, value.position, 0) !== null) continue;
            if (kind.same(kindNominal) || kind.same(kindInterface) || kind.same(kindApplication) || kind.library()) {
                const equal = kind.same(kindNominal) || kind.same(kindInterface)
                    ? types.nominalOwner(input).position === types.nominalOwner(value).position
                    : !kind.same(kindApplication) || types.applicationHead(input).position === types.applicationHead(value).position;
                if (!equal) {
                    if (scan.proposal !== null) return false;
                    continue;
                }
                const count = types.argumentCount(input);
                if (!reports.admitWork(chargeCandidate, count, site)) return false;
                for (let next = count; next > 0; next -= 1) {
                    appendRow(scan.pending, new Equation(types.argument(input, next - 1), types.argument(value, next - 1)));
                }
            } else if (kind.same(kindCallable)) {
                const count = types.parameterCount(input);
                if (types.parameterCount(value) !== count) {
                    if (scan.proposal !== null) return false;
                    continue;
                }
                if (scan.proposal !== null && !scan.proposal.result(types, input, value)) return false;
                if (!reports.admitWork(chargeCandidate, count + 1, site)) return false;
                appendRow(scan.pending, new Equation(types.resultType(input), types.resultType(value)));
                for (let next = count; next > 0; next -= 1) {
                    if (scan.proposal !== null && !types.parameterAccess(input, next - 1).same(types.parameterAccess(value, next - 1))) return false;
                    appendRow(scan.pending, new Equation(types.parameterType(input, next - 1), types.parameterType(value, next - 1)));
                }
            }
        }
        return true;
    }

    defaultLiteral(this: mut<Solutions>, types: mut<Types>, input: TypeId, literals: PendingOperands, position: uint32, site: Span): boolean {
        if (!types.kind(input).same(kindVariable)) return true;
        const variable = types.variable(input);
        if (variable.declaration.position !== this.owner.position) return true;
        const slot = variable.position;
        const known = rowAt(this.values, slot);
        if (known !== null && !known.defaulted) return true;
        if (!literals.hasLiteral(position)) return true;
        const inferred = types.primitive(new Kind(literals.literal(position).defaultDomain()));
        if (known !== null) return known.type.position === inferred.position;
        this.assign(new Solution(slot, inferred, site, true));
        return true;
    }
}

class CallableEquation {
    private readonly formal: TypeId;
    private readonly actual: TypeId | null;
    private readonly arrow: PendingArrow | null;
    private readonly site: Span;

    private constructor(formal: TypeId, actual: TypeId | null, arrow: PendingArrow | null, site: Span) {
        this.formal = formal;
        this.actual = actual;
        this.arrow = arrow;
        this.site = site;
    }

    static typed(formal: TypeId, actual: TypeId, site: Span): CallableEquation {
        return new CallableEquation(formal, actual, null, site);
    }

    static contextual(formal: TypeId, arrow: PendingArrow, site: Span): CallableEquation {
        return new CallableEquation(formal, null, arrow, site);
    }

    private checkedType(): TypeId {
        if (this.actual === null) throw new Error("Expected typed callable");
        return this.actual;
    }

    private fixedArmMatches(syntax: Syntax, builder: BodyBuilder, headers: mut<Headers>, fixed: TypeId,
        arity: uint32, reports: mut<Reports>): boolean {
        const union = headers.types().kind(fixed).same(kindUnion);
        const count: uint32 = union ? headers.types().alternativeCount(fixed) : 1;
        if (!reports.admitWork(chargeCandidate, count, this.site)) return false;
        for (let index: uint32 = 0; index < count; index += 1) {
            const arm = union ? headers.types().alternative(fixed, index) : fixed;
            if (!headers.types().kind(arm).same(kindCallable) || headers.types().parameterCount(arm) !== arity) continue;
            const shape = this.arrow === null ? this.checkedType() : this.arrow.shape(syntax, builder.bindings, headers, arm, reports);
            if (reports.stopped()) return false;
            if (shape !== null && shape.position === arm.position) return true;
        }
        return false;
    }

    private uniqueArm(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, solution: mut<Solutions>,
        reports: mut<Reports>): Arm | null {
        const arity = this.arrow === null ? headers.types().parameterCount(this.checkedType()) : legacyParameterCount(syntax, this.arrow.site);
        const count = headers.types().alternativeCount(this.formal);
        if (!reports.admitWork(chargeCandidate, count, this.site)) return null;
        let found: Arm | null = null;
        for (let index: uint32 = 0; index < count; index += 1) {
            const arm = headers.types().alternative(this.formal, index);
            const kind = headers.types().kind(arm);
            if (kind.same(kindVariable)) {
                const fixed = solution.fixed(headers.types(), arm);
                if (fixed === null || this.fixedArmMatches(syntax, builder, headers, fixed, arity, reports)
                    || reports.stopped()) return null;
                continue;
            }
            if (kind.same(kindApplication)) return null;
            if (!kind.same(kindCallable) || headers.types().parameterCount(arm) !== arity) continue;
            let scan = new Match(true);
            const matches = this.arrow === null
                ? solution.match(headers.types(), arm, this.checkedType(), this.site, reports, scan)
                : solution.matchArrow(syntax, builder, headers, arm, this.arrow, reports, scan);
            if (!matches) {
                if (reports.stopped()) return null;
                continue;
            }
            const proposal = move(scan).takeProposal();
            if (!proposal.compatible(headers, builder, solution, reports, this.site)) {
                if (reports.stopped()) return null;
                continue;
            }
            if (found !== null) return null;
            found = move(proposal);
        }
        return move(found);
    }

    settle(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, solution: mut<Solutions>, reports: mut<Reports>): boolean {
        const arm = this.uniqueArm(syntax, headers, builder, solution, reports);
        return arm !== null && arm.commit(solution, reports, this.site);
    }
}

function settleCallables(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, solution: mut<Solutions>,
    pending: mut<List<CallableEquation>>, reports: mut<Reports>, site: Span): boolean {
    while (rowCount(pending) !== 0 && !solution.complete()) {
        const count = rowCount(pending);
        if (!reports.admitWork(chargeCandidate, count, site)) return false;
        const previous = solution.progress();
        let keep: uint32 = 0;
        for (let index: uint32 = 0; index < count; index += 1) {
            const equation = rowAt(pending, index);
            const settled = equation.settle(syntax, headers, builder, solution, reports);
            if (reports.stopped()) return false;
            if (!settled) {
                if (keep !== index) swapRows(pending, keep, index);
                keep += 1;
            }
            if (solution.complete()) return true;
        }
        while (rowCount(pending) > keep) popRow(pending);
        if (solution.progress() === previous) break;
    }
    return true;
}

function outerContext(headers: mut<Headers>, builder: mut<BodyBuilder>, method: MethodSelection, reports: mut<Reports>, site: Span): Environment | null {
    if (method.bound !== null) return headers.contracts.atHead(method.bound).environment;
    const receiver = builder.action(method.base);
    if (receiver === null) throw new Error("Missing member receiver");
    return builder.substitutions.receiver(headers.editTypes(), receiver.type, reports, site);
}

type Trial = Choice<Candidate, Finding>;

export function infer(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, call: NodeId, position: uint32,
    declaration: DeclarationId, signature: TypeId, method: MethodSelection | null,
    literals: PendingOperands | null, locals: mut<LocalFlow>, reports: mut<Reports>): Trial | null {
    const definition = syntax.definition(declaration.position);
    const list = legacyTypeParameters(syntax, definition);
    const supplied = legacyTypeArguments(syntax, call);
    const explicit: uint32 = supplied === null ? 0 : syntax.childCount(supplied);
    const count: uint32 = list === null ? 0 : syntax.childCount(list);
    const site = syntax.span(call);
    if (supplied !== null && explicit > count) {
        return chooseRight<Candidate, Finding>(Finding.difference(issueSIG03, syntax.span(supplied),
            syntax.span(legacyDefinitionName(syntax, definition)), count, explicit));
    }
    if (list === null) return chooseLeft<Candidate, Finding>(new Candidate(position, signature, null, null));
    if (!reports.admitWork(chargeCandidate, count, site)) return null;
    let solution = new Solutions(declaration, explicit, count);
    let parameters = new IdList<TypeDomain>();
    let hasConstructor = false;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        if (supplied !== null && slot < explicit) {
            const node = syntax.child(supplied, slot);
            const domain = headers.types().bounds.binderDomain(declaration, slot);
            const literal = legacyStaticLiteral(syntax, node);
            const source = builder.inputSource(node);
            let actual: TypeId | null;
            if (literal) actual = domain === null ? null : staticLiteral(syntax, headers.editTypes(), node, domain, reports);
            else if (source !== null && domain !== null) {
                if (!builder.preparation.trial() && is<LocalValue>(source) && !locals.writes.readableInput(node)) {
                    return chooseRight<Candidate, Finding>(Finding.plain(issueLOCAL01,
                        syntax.span(node), syntax.span(syntax.child(source.site, 0))));
                }
                const input = namedInput(syntax, headers, builder, locals, node, domain, reports);
                if (input === null) return null;
                actual = input.type;
            } else actual = headers.typeAt(node);
            if (reports.stopped() || builder.preparation.pending()) return null;
            if (actual === null && !literal && source === null) return null;
            if (actual === null || !sameTypeId(headers.types().staticDomain(actual), domain)) {
                return chooseRight<Candidate, Finding>(Finding.plain(issueKIND03,
                    syntax.span(node), syntax.span(syntax.child(list, slot))));
            }
            const expected = headers.types().bounds.binderArity(declaration, slot);
            const arity = headers.types().constructorArity(actual);
            if (arity !== expected) {
                return chooseRight<Candidate, Finding>(Finding.difference(issueKIND02, syntax.span(node),
                    syntax.span(syntax.child(list, slot)), expected, arity));
            }
            const reason = headers.requirement(declaration, slot);
            if (reason !== null && headers.types().kind(actual).same(kindVoid)) return chooseRight<Candidate, Finding>(reason.missing(syntax.span(node)));
            if (arity > 0) hasConstructor = true;
            solution.assign(new Solution(slot, actual, syntax.span(node), false));
            parameters.append(arity > 0 ? actual : headers.editTypes().parameter(declaration, slot));
        } else {
            if (headers.types().bounds.binderArity(declaration, slot) !== 0) {
                return chooseRight<Candidate, Finding>(Finding.plain(issueCALL06, site, syntax.span(syntax.child(list, slot))));
            }
            parameters.append(headers.editTypes().parameter(declaration, slot));
        }
    }
    if (count > explicit) {
        const domain = hasConstructor ? builder.substitutions.apply(headers.editTypes(), declaration, signature, parameters, reports, site) : signature;
        if (domain === null) return null;
        const inputs = headers.types().parameterCount(domain);
        if (!reports.admitWork(chargeCandidate, inputs, site)) return null;
        const first = legacyFirstArgument(syntax, call);
        let direct = new Match(false);
        let deferred: List<CallableEquation> | null = null;
        for (let slot: uint32 = 0; slot < inputs; slot += 1) {
            if (literals !== null && (literals.hasLiteral(first + slot) || literals.choice(first + slot) !== null)) continue;
            const node = syntax.child(call, first + slot);
            const arrow = literals === null ? null : literals.arrow(first + slot);
            const formal = headers.types().parameterType(domain, slot);
            const open = headers.types().kind(formal).same(kindUnion) && headers.types().open(formal);
            let matches: boolean;
            if (arrow !== null) {
                if (open) {
                    if (deferred === null) deferred = createList<CallableEquation>();
                    appendRow(deferred, CallableEquation.contextual(formal, arrow, syntax.span(node)));
                    continue;
                }
                matches = solution.matchArrow(syntax, builder, headers, formal, arrow, reports, direct);
            } else {
                const argument = builder.action(node);
                if (argument === null) throw new Error("Missing input equation");
                const actual = argument.type;
                if (open && headers.types().kind(actual).same(kindCallable)) {
                    if (deferred === null) deferred = createList<CallableEquation>();
                    appendRow(deferred, CallableEquation.typed(formal, actual, syntax.span(node)));
                    continue;
                }
                matches = solution.match(headers.types(), formal, actual, syntax.span(node), reports, direct);
            }
            if (!matches) {
                if (reports.stopped()) return null;
                return chooseRight<Candidate, Finding>(Finding.plain(issueCALL06,
                    syntax.span(node), syntax.span(legacyParameter(syntax, definition, slot))));
            }
        }
        if (deferred !== null && !settleCallables(syntax, headers, builder, solution, deferred, reports, site)) return null;
        if (literals !== null) {
            const before = solution.progress();
            for (let slot: uint32 = 0; slot < inputs; slot += 1) {
                const origin = syntax.span(syntax.child(call, first + slot));
                const formal = headers.types().parameterType(domain, slot);
                if (!solution.defaultLiteral(headers.editTypes(), formal, literals, first + slot, origin)) {
                    return chooseRight<Candidate, Finding>(Finding.plain(issueCALL06,
                        origin, syntax.span(legacyParameter(syntax, definition, slot))));
                }
            }
            if (deferred !== null && before !== solution.progress()
                && !settleCallables(syntax, headers, builder, solution, deferred, reports, site)) return null;
        }
    }
    let argumentsList = new IdList<TypeDomain>();
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const actual = solution.at(slot);
        const binder = syntax.span(syntax.child(list, slot));
        if (actual === null) return chooseRight<Candidate, Finding>(Finding.plain(issueCALL06, site, binder));
        if (!sameTypeId(headers.types().staticDomain(actual), headers.types().bounds.binderDomain(declaration, slot))) {
            return chooseRight<Candidate, Finding>(Finding.plain(issueKIND03, solution.site(slot), binder));
        }
        const reason = headers.requirement(declaration, slot);
        if (headers.types().kind(actual).same(kindVoid) && reason !== null) return chooseRight<Candidate, Finding>(reason.missing(solution.site(slot)));
        argumentsList.append(actual);
    }
    const context = builder.substitutions.bind(headers.editTypes(), declaration, argumentsList, reports, site);
    if (context === null) return null;
    let enclosing: Environment | null = null;
    let uses: List<ThreadUse> | null = null;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const actual = argumentsList.at(slot);
        const formal = headers.editTypes().parameter(declaration, slot);
        const origin = solution.site(slot);
        const group = headers.contracts.groupIndex(formal);
        let thread = true;
        if (headers.types().bounds.threadConstrained(declaration, slot)) {
            if (uses === null) uses = createList<ThreadUse>();
            thread = permitsThread(syntax, headers.types(), headers.formation().annotations, declaration, slot, actual, uses, reports, origin);
        }
        if (!thread || !permitsTransfer(headers.types(), headers.types().bounds.transferBound(declaration, slot), actual, reports, origin)
            || (group !== null && headers.types().kind(actual).same(kindVoid))) {
            if (reports.stopped()) return null;
            return chooseRight<Candidate, Finding>(Finding.plain(issueBOUND01, origin, syntax.span(syntax.child(list, slot))));
        }
        if (group === null) continue;
        if (method !== null && method.access !== null && enclosing === null) {
            enclosing = outerContext(headers, builder, method, reports, site);
            if (enclosing === null) return null;
        }
        const nominal = headers.types().kind(actual).same(kindNominal) ? headers.types().nominalOwner(actual) : null;
        if (nominal !== null && !builder.preparation.requireHeader(syntax, headers.inputs, nominal, call, reports)) return null;
        const receiver = nominal === null ? actual : headers.declaredType(syntax, nominal);
        const width = headers.contracts.group(group).count();
        for (let index: uint32 = 0; index < width; index += 1) {
            const required = headers.contracts.inGroup(headers.contracts.group(group), index);
            if (!reports.admitWork(chargeConformance, 1, origin)) return null;
            if (headers.resolveClaim(builder.substitutions, receiver, actual, required, enclosing, context, reports, origin) === null) {
                if (reports.stopped()) return null;
                return chooseRight<Candidate, Finding>(Finding.plain(issueBOUND01, origin, syntax.span(required.head)));
            }
        }
    }
    const result = builder.substitutions.project(headers.editTypes(), context, signature, reports, site);
    return result === null ? null : chooseLeft<Candidate, Finding>(new Candidate(position, result, context, move(uses)));
}
