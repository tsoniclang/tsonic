import { reduce } from "./reduction.js";
import { missingBound, prove, Proven, Question, supplier } from "./conditions.js";
import { issueBOUND01, issueKIND01, issueKIND02 } from "../../diagnostics/codes.js";
import { chargeConformance } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { Error, type ImplicitlyCopyable, is, type mut, move, type uint32 } from "../../platform/core.js";
import { type List, rowAt, rowCount, createList, appendRow, popRow } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { IdList } from "../../base/identity/list.js";
import { kindNominal, kindVariable, kindWildcard } from "../../types/domains/domains.js";
import {
    ConstructorInput,
    ConditionInput,
    StaticInput,
    ValueInput,
    subjectType,
    subjectOf,
    subjectScope,
} from "../../types/formation/bounds.js";
import type { Types } from "../../types/formation/formation.js";
import type { Span } from "../../source/span.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import {
    children,
    singleChild,
    noArguments,
    type TypeId,
    type TypeList,
    type TypeRow,
    type TypeRange,
    Variable,
} from "../../types/rows/type-rows.js";
import { Filled, tuple } from "../contracts/applications.js";
import type { Headers } from "../contracts/completed.js";
import { Application, ConstructorUse } from "../inputs/kinds.js";

const incompatible = "It does not accept every argument allowed here or guarantee the required result.";
const asksMore = "It does not take every type that can be given to it here. Its bound asks for more.";

function domain(types: Types, parameter: Variable): ConstructorInput {
    const input = types.bounds.domain(parameter.declaration, parameter.position);
    if (!is<ConstructorInput>(input)) {
        throw new Error("Expected a constructor parameter");
    }
    return input;
}

function suppliedEntries(types: Types, type: TypeId): TypeRange {
    if (types.kind(type).same(kindVariable)) {
        return domain(types, types.variable(type)).entries;
    }
    return types.constructorInfo(type).entries;
}

function arbitrary(types: Types, entries: TypeRange): TypeList {
    let args = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < entries.count; i += 1) {
        args.append(types.argument(entries, i));
    }
    return move(args);
}

function compatible(types: Types, parameter: Variable, actual: TypeId, pending: mut<List<Filled>>): boolean {
    const expected = types.bounds.domain(parameter.declaration, parameter.position);
    if (is<ConstructorInput>(expected)) {
        if (types.constructorArity(actual) !== expected.entries.count) {
            return false;
        }
        // The supplier consumes the agreed tuple. Its demand on a constructor
        // argument is the premise of the next comparison, reversing direction.
        appendRow(pending, new Filled(parameter, actual, null, null));
        return true;
    }
    const domain = types.staticDomain(actual);
    if (is<StaticInput>(expected)) {
        return domain !== null && domain.same(expected.domain);
    }
    if (is<ConditionInput>(expected)) {
        return types.condition(actual);
    }
    return domain === null && types.constructorArity(actual) === 0 && !types.condition(actual);
}

class Trial implements ImplicitlyCopyable {
    readonly use: Filled;
    readonly site: NodeId;
    constructor(use: Filled, site: NodeId) {
        this.use = use;
        this.site = site;
    }

    check(bindings: Bindings, headers: mut<Headers>, pending: mut<List<Filled>>, reports: mut<Reports>): NodeId | null {
        const asked = this.use.parameter;
        const required = domain(headers.types(), asked);
        const given = subjectType(this.use.actual);
        const count = required.entries.count;
        const at = bindings.syntax().span(this.site);
        const declaration = bindings.nameNode(asked.declaration);
        if (
            headers.types().constructorArity(given) !== count ||
            count === 0 ||
            !reports.admitWork(chargeConformance, count, at)
        ) {
            return declaration;
        }
        const entries = suppliedEntries(headers.types(), given);
        const actuals = arbitrary(headers.types(), required.entries);
        for (let i: uint32 = 0; i < count; i += 1) {
            const formal = headers.types().variable(headers.types().argument(entries, i));
            if (!compatible(headers.types(), formal, actuals.at(i), pending)) {
                return bindings.nameNode(formal.declaration);
            }
        }
        const result = headers.openConstructor(given, actuals, reports, at);
        if (result === null || headers.types().condition(result) !== is<ConditionInput>(required.result)) {
            return declaration;
        }
        const scope = tuple(headers.editTypes(), entries, actuals, result);
        for (let i: uint32 = 0; i < count; i += 1) {
            const formal = headers.types().variable(headers.types().argument(entries, i));
            const filled = new Filled(formal, actuals.at(i), scope, null);
            const unmet = missingBound(bindings, headers, filled, this.site, reports);
            if (unmet !== null) {
                if (!reports.stopped()) {
                    reports.report(Finding.hinted(issueKIND02.diagnostic, at, bindings.syntax().span(unmet), asksMore));
                }
                return unmet;
            }
        }
        const promise = required.promise;
        if (promise !== null) {
            const enclosing = this.use.enclosing;
            const local = this.use.scope;
            const outer = enclosing === null ? promise : headers.project(enclosing, promise, reports, at);
            const needed = outer === null || local === null ? outer : headers.project(local, outer, reports, at);
            if (needed === null) {
                return declaration;
            }
            const answer = prove(bindings, headers, new Question(result, needed, noArguments, this.site), reports);
            if (!is<Proven>(answer)) {
                return declaration;
            }
        }
        return null;
    }
}

export function takesAll(
    bindings: Bindings,
    headers: mut<Headers>,
    use: Filled,
    site: NodeId,
    reports: mut<Reports>,
): boolean {
    const initial = headers.claimMark();
    const before = reports.findingCount();
    let pending = createList<Filled>();
    appendRow(pending, use);
    while (rowCount(pending) !== 0 && !reports.stopped()) {
        const trial = new Trial(popRow(pending), site);
        const unmet = trial.check(bindings, headers, pending, reports);
        if (unmet !== null || reports.findingCount() !== before) {
            headers.rewindClaims(initial);
            if (unmet !== null && !reports.stopped() && reports.findingCount() === before) {
                const syntax = bindings.syntax();
                reports.report(
                    Finding.hinted(issueKIND02.diagnostic, syntax.span(site), syntax.span(unmet), incompatible),
                );
            }
            return false;
        }
    }
    if (reports.stopped()) {
        headers.rewindClaims(initial);
        return false;
    }
    return true;
}

export function uniformSupplier(
    bindings: Bindings,
    headers: mut<Headers>,
    parameter: Variable,
    request: Question,
    reports: mut<Reports>,
): NodeId | null {
    const required = domain(headers.types(), parameter);
    const given = subjectType(request.subject);
    if (required.promise === null || headers.types().constructorArity(given) !== required.entries.count) {
        return null;
    }
    const actuals = arbitrary(headers.types(), required.entries);
    const member = request.site;
    const at = bindings.syntax().span(member);
    const applied = headers.openConstructor(given, actuals, reports, at);
    const result = applied === null ? null : reduce(bindings, headers, applied, at, reports);
    if (result === null || !headers.types().kind(result).same(kindNominal)) {
        return null;
    }
    const demand = new Question(result, request.predicate, noArguments, member);
    const answer = supplier(bindings, headers, demand, member, reports);
    return is<Proven>(answer) ? answer.supplier : null;
}

export function arbitraryApplication(types: mut<Types>, formal: TypeId): TypeId {
    if (!types.kind(formal).same(kindVariable) || types.constructorArity(formal) === 0) {
        return formal;
    }
    const entries = domain(types, types.variable(formal)).entries;
    const argumentsList = arbitrary(types, entries);
    return types.application(formal, argumentsList);
}

export function independent(
    types: Types,
    formal: TypeId,
    signature: TypeId,
    site: Span,
    reports: mut<Reports>,
): boolean {
    const entries = domain(types, types.variable(formal)).entries;
    let seen = new PairIndex();
    let pending = new IdList<TypeRow>();
    pending.append(signature);
    while (pending.count() !== 0) {
        const current = pending.pop();
        if (!types.open(current) || seen.insert(current.position, 0, 0) !== null) {
            continue;
        }
        if (!reports.admitWork(chargeConformance, entries.count, site)) {
            return false;
        }
        for (let i: uint32 = 0; i < entries.count; i += 1) {
            if (current.same(types.argument(entries, i))) {
                return false;
            }
        }
        const part = singleChild(types.at(current).shape);
        if (part !== null) {
            pending.append(part);
        }
        const parts = children(types.at(current).shape);
        if (parts === null) {
            continue;
        }
        if (!reports.admitWork(chargeConformance, parts.count, site)) {
            return false;
        }
        for (let i: uint32 = 0; i < parts.count; i += 1) {
            pending.append(types.argument(parts, i));
        }
    }
    return true;
}

export function checkArgument(
    bindings: Bindings,
    headers: mut<Headers>,
    filled: Filled,
    site: NodeId,
    reports: mut<Reports>,
): boolean {
    const actual = subjectType(filled.actual);
    if (headers.types().kind(actual).same(kindWildcard)) {
        return true;
    }
    const formal = filled.parameter;
    const input = headers.types().bounds.domain(formal.declaration, formal.position);
    if (is<ConstructorInput>(input)) {
        return takesAll(bindings, headers, filled, site, reports) || !reports.stopped();
    }
    const syntax = bindings.syntax();
    if (is<StaticInput>(input)) {
        const type = headers.types().staticDomain(actual);
        if (type !== null && type.same(input.domain)) {
            return true;
        }
    } else if (is<ConditionInput>(input)) {
        if (headers.types().condition(actual)) {
            return true;
        }
    } else if (
        is<ValueInput>(input) &&
        !headers.types().condition(actual) &&
        headers.types().constructorArity(actual) === 0 &&
        headers.types().staticDomain(actual) === null
    ) {
        const before = reports.findingCount();
        const parameter = headers.types().parameterAt(formal.declaration, formal.position);
        if (parameter === null || rowCount(headers.types().bounds.conditions(parameter)) === 0) {
            return true;
        }
        const subject = headers.subjectAt(bindings, site, filled.actual);
        const value = reduce(bindings, headers, subject, syntax.span(site), reports);
        if (value === null) {
            return !reports.stopped();
        }
        const request = value.same(actual)
            ? filled
            : new Filled(formal, subjectOf(subjectScope(subject), value), filled.scope, filled.enclosing);
        const missing = missingBound(bindings, headers, request, site, reports);
        if (missing === null || reports.findingCount() !== before || reports.stopped()) {
            return !reports.stopped();
        }
        return reports.report(Finding.plain(issueBOUND01, syntax.span(site), syntax.span(missing)));
    }
    return reports.report(
        Finding.plain(issueKIND01, syntax.span(site), syntax.span(bindings.nameNode(formal.declaration))),
    );
}

function checkUse(bindings: Bindings, headers: mut<Headers>, use: ConstructorUse, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    const entries = domain(headers.types(), use.parameter).entries;
    const count = entries.count;
    if (syntax.childCount(use.target) !== count + 1 || count === 0) {
        return true;
    }
    if (!reports.admitWork(chargeConformance, count, syntax.span(use.target))) {
        return false;
    }
    let actuals = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const actual = headers.typeAt(syntax.child(use.target, i + 1));
        if (actual === null) {
            return !reports.stopped();
        }
        actuals.append(actual);
    }
    const scope = tuple(headers.editTypes(), entries, actuals, null);
    for (let i: uint32 = 0; i < count; i += 1) {
        const formal = headers.types().variable(headers.types().argument(entries, i));
        const filled = new Filled(formal, actuals.at(i), scope, null);
        if (!checkArgument(bindings, headers, filled, syntax.child(use.target, i + 1), reports)) {
            return false;
        }
    }
    return true;
}

// Check a written application once after completing its omitted arguments.
// Use the actual argument site, or the application for an omitted argument.
export function checkApplications(
    bindings: Bindings,
    headers: mut<Headers>,
    applications: List<Application | ConstructorUse>,
    reports: mut<Reports>,
): boolean {
    const syntax = bindings.syntax();
    for (let index: uint32 = 0; index < rowCount(applications); index += 1) {
        const application = rowAt(applications, index);
        if (is<ConstructorUse>(application)) {
            if (!checkUse(bindings, headers, application, reports)) {
                return false;
            }
            continue;
        }
        const args = headers.actuals(syntax, application, reports);
        if (reports.stopped()) {
            return false;
        }
        if (args === null) {
            continue;
        }
        const owner = application.owner;
        const scope = headers.editTypes().environment(owner, args, null);
        const end = application.last(syntax);
        for (let i = application.first(); i < args.count(); i += 1) {
            const site = i < end ? application.site(syntax, i) : application.target;
            const filled = Filled.at(headers.types(), scope, null, i);
            if (!checkArgument(bindings, headers, filled, site, reports)) {
                return false;
            }
        }
    }
    return !reports.stopped();
}
