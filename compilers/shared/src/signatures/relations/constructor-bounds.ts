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
import type { Environment } from "../../types/rows/environments.js";
import {
    noArguments,
    type TypeId,
    type TypeList,
    type TypeRow,
    type TypeRange,
    Variable,
} from "../../types/rows/type-rows.js";
import { Filled } from "../contracts/applications.js";
import type { Headers } from "../contracts/completed.js";
import { Application, ConstructorUse } from "../inputs/kinds.js";

const asksMore = "It does not accept every argument allowed here or guarantee the required result.";

export class GivenConstructor implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly parameter: Variable;

    constructor(type: TypeId, parameter: Variable) {
        this.type = type;
        this.parameter = parameter;
    }
}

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

// Domain entries are declaration parameters, not consecutive hole indices.
// Keep fixed inputs of a partially applied nominal head in the substitution.
function tuple(types: mut<Types>, entries: TypeRange, argumentsList: TypeList, result: TypeId | null): Environment {
    const first = types.variable(types.argument(entries, 0));
    const owner = first.declaration;
    const nominal = result !== null && types.kind(result).same(kindNominal) && types.nominalOwner(result).same(owner);
    let args = new IdList<TypeRow>();
    let next: uint32 = 0;
    for (let i: uint32 = 0; i < entries.count; i += 1) {
        const variable = types.variable(types.argument(entries, i));
        while (next < variable.position) {
            if (result !== null && nominal && next < types.argumentCount(result)) {
                args.append(types.argument(result, next));
            } else {
                args.append(types.parameter(owner, next));
            }
            next += 1;
        }
        args.append(argumentsList.at(i));
        next += 1;
    }
    if (result !== null && nominal) {
        while (next < types.argumentCount(result)) {
            args.append(types.argument(result, next));
            next += 1;
        }
    }
    return types.environment(owner, args, null);
}

function arbitrary(types: Types, entries: TypeRange): TypeList {
    let args = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < entries.count; i += 1) {
        args.append(types.argument(entries, i));
    }
    return move(args);
}

function compatible(types: Types, parameter: Variable, actual: TypeId, pending: mut<List<GivenConstructor>>): boolean {
    const expected = types.bounds.domain(parameter.declaration, parameter.position);
    if (is<ConstructorInput>(expected)) {
        if (types.constructorArity(actual) !== expected.entries.count) {
            return false;
        }
        // The supplier consumes the agreed tuple. Its demand on a constructor
        // argument is the premise of the next comparison, reversing direction.
        appendRow(pending, new GivenConstructor(actual, parameter));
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
    readonly use: GivenConstructor;
    readonly site: NodeId;
    constructor(use: GivenConstructor, site: NodeId) {
        this.use = use;
        this.site = site;
    }

    check(
        bindings: Bindings,
        headers: mut<Headers>,
        pending: mut<List<GivenConstructor>>,
        reports: mut<Reports>,
    ): NodeId | null {
        const asked = this.use.parameter;
        const required = domain(headers.types(), asked);
        const given = this.use.type;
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
                return unmet;
            }
        }
        const promise = required.promise;
        if (promise !== null) {
            const answer = prove(bindings, headers, new Question(result, promise, noArguments, this.site), reports);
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
    use: GivenConstructor,
    site: NodeId,
    reports: mut<Reports>,
): boolean {
    const initial = headers.claimMark();
    const before = reports.findingCount();
    let pending = createList<GivenConstructor>();
    appendRow(pending, use);
    while (rowCount(pending) !== 0 && !reports.stopped()) {
        const trial = new Trial(popRow(pending), site);
        const unmet = trial.check(bindings, headers, pending, reports);
        if (unmet !== null || reports.findingCount() !== before) {
            headers.rewindClaims(initial);
            if (unmet !== null && !reports.stopped() && reports.findingCount() === before) {
                const syntax = bindings.syntax();
                reports.report(Finding.hinted(issueKIND02.diagnostic, syntax.span(site), syntax.span(unmet), asksMore));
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
    use: GivenConstructor,
    member: NodeId,
    reports: mut<Reports>,
): NodeId | null {
    const required = domain(headers.types(), use.parameter);
    const promise = required.promise;
    if (promise === null || headers.types().constructorArity(use.type) !== required.entries.count) {
        return null;
    }
    const actuals = arbitrary(headers.types(), required.entries);
    const result = headers.openConstructor(use.type, actuals, reports, bindings.syntax().span(member));
    if (result === null) {
        return null;
    }
    const request = new Question(result, promise, noArguments, member);
    const answer = supplier(bindings, headers, request, member, reports);
    return is<Proven>(answer) ? answer.supplier : null;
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
        const use = new GivenConstructor(actual, formal);
        return takesAll(bindings, headers, use, site, reports) || !reports.stopped();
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
