import type { Bindings } from "../../names/resolution/scopes.js";
import { missingOperator } from "./contracts.js";
import { type TypeId, type TypeList, type TypeRow, Variable } from "../../types/rows/type-rows.js";
import { ClaimSearch, type Contracts } from "./contracts.js";
import { type borrow, Error, is, type ImplicitlyCopyable, move, type mut, type uint32 } from "../../platform/core.js";
import { typeParameters } from "../../names/bindings/inputs.js";
import { explicitCopy, implicitCopy, supportsCopy, supportsPlain } from "../../types/relations/relations.js";
import { IdList } from "../../base/identity/list.js";
import { chargeConformance } from "../../diagnostics/dimensions.js";
import { issueBOUND01, issueSEND01 } from "../../diagnostics/codes.js";
import {
    kindUnion,
    kindAbsence,
    kindNominal,
    kindVariable,
    kindVoid,
    kindWildcard,
} from "../../types/domains/domains.js";
import { sendable, shareable } from "../../names/declarations/standard.js";
import { ThreadBounds, ThreadClaim } from "../types/threads.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { appendRow, rowAt, rowCount, type List } from "../../platform/list.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type Environment } from "../../types/rows/environments.js";
import type { Types } from "../../types/formation/formation.js";
import type { ScalarSet } from "../../types/builtins/open-numbers.js";
import { inputPosition } from "../../types/relations/requirements.js";
import type { SignatureFormation } from "../types/annotations.js";
import { Application, type ConstructorUse } from "../inputs/kinds.js";

function permitsThread(
    bounds: ThreadBounds,
    bound: Variable,
    claim: ThreadClaim,
    claims: mut<List<ThreadClaim>>,
    reports: mut<Reports>,
): boolean {
    if (!bounds.types.bounds.threadBound(bound.declaration, bound.position, claim.capability)) {
        return true;
    }
    // No result travels for void. A use in a value position is checked separately.
    if (claim.capability.send && bounds.types.kind(claim.type).same(kindVoid)) {
        return true;
    }
    if (!bounds.supports(claim, reports)) {
        return false;
    }
    appendRow(claims, claim);
    return true;
}

export class ThreadInput implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly site: Span;

    constructor(type: TypeId, site: Span) {
        this.type = type;
        this.site = site;
    }
}

// A type that stands for a parameter. `scope` has the types for all parameters of the declaration, and `enclosing` those for the class
// around it. Both are null if the bounds of the parameter name none.
export class Filled implements ImplicitlyCopyable {
    readonly parameter: Variable;
    readonly actual: TypeId;
    readonly scope: Environment | null;
    readonly enclosing: Environment | null;

    constructor(parameter: Variable, actual: TypeId, scope: Environment | null, enclosing: Environment | null) {
        this.parameter = parameter;
        this.actual = actual;
        this.scope = scope;
        this.enclosing = enclosing;
    }

    static at(types: Types, scope: Environment, enclosing: Environment | null, slot: uint32): Filled {
        return new Filled(
            new Variable(scope.owner, slot, false),
            types.argument(scope.actuals, slot),
            scope,
            enclosing,
        );
    }
}

// Whether the type can take the place of this type parameter. What follows from it is added to the claims.
export function permitsThreads(
    bounds: ThreadBounds,
    parameter: Variable,
    input: ThreadInput,
    claims: mut<List<ThreadClaim>>,
    reports: mut<Reports>,
): boolean {
    return (
        permitsThread(bounds, parameter, new ThreadClaim(input.site, input.type, sendable), claims, reports) &&
        permitsThread(bounds, parameter, new ThreadClaim(input.site, input.type, shareable), claims, reports)
    );
}

// Whether each value of the type is of one of the scalar types in the bound. A union of them is no member.
function permitsScalars(types: Types, set: ScalarSet | null, actual: TypeId): boolean {
    if (set === null) {
        return true;
    }
    const given = types.scalars(actual);
    return given !== null && set.contains(given);
}

// Unions are flat. Only absence at the top level competes with the missing result.
function nonNullable(types: Types, type: TypeId): boolean {
    const union = types.kind(type).same(kindUnion);
    const count: uint32 = union ? types.alternativeCount(type) : 1;
    for (let i: uint32 = 0; i < count; i += 1) {
        const item = union ? types.alternative(type, i) : type;
        const kind = types.kind(item);
        if (kind.same(kindAbsence) || kind.same(kindVoid)) {
            return false;
        }
        if (!kind.same(kindVariable)) {
            continue;
        }
        const variable = types.variable(item);
        if (!types.bounds.nonNullBound(variable.declaration, variable.position)) {
            return false;
        }
    }
    return true;
}

export function permitsValue(
    types: Types,
    parameter: Variable,
    actual: TypeId,
    reports: mut<Reports>,
    site: Span,
): boolean {
    const owner = parameter.declaration;
    const slot = parameter.position;
    if (!permitsScalars(types, types.bounds.numbers(owner, slot), actual)) {
        return false;
    }
    if (types.bounds.nonNullBound(owner, slot) && !nonNullable(types, actual)) {
        return false;
    }
    if (types.bounds.plainBound(owner, slot) && !supportsPlain(types, actual, reports, site)) {
        return false;
    }
    const transfer = types.bounds.transferBound(owner, slot);
    if (transfer === null) {
        return true;
    }
    if (types.kind(actual).same(kindVoid)) {
        return false;
    }
    return supportsCopy(types, actual, transfer.implicit() ? implicitCopy : explicitCopy, reports, site);
}

// The arguments of an application with the defaults behind them. Null if one has a finding. The parameters before a default are open.
export function actualsOf(
    syntax: Syntax,
    application: Application,
    types: mut<Types>,
    formation: mut<SignatureFormation>,
    reports: mut<Reports>,
): TypeList | null {
    const owner = application.owner;
    let actuals = new IdList<TypeRow>();
    for (let slot: uint32 = 0; slot < application.first(); slot += 1) {
        actuals.append(types.parameter(owner, slot));
    }
    for (let slot = application.first(); slot < application.last(syntax); slot += 1) {
        const actual = formation.annotations.get(application.site(syntax, slot));
        if (actual === null) {
            return null;
        }
        actuals.append(actual);
    }
    return formation.substitutions.complete(types, owner, actuals, reports, syntax.span(application.target))
        ? move(actuals)
        : null;
}

export class Applications {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly claims: borrow<Contracts, claims>;
    private found: mut<List<ThreadClaim>, found>;

    constructor(bindings: Bindings, claims: Contracts, found: mut<List<ThreadClaim>>) {
        this.bindings = bindings;
        this.claims = claims;
        this.found = found;
    }

    // The applications from this one on.
    check(
        this: mut<Applications>,
        types: mut<Types>,
        formation: mut<SignatureFormation>,
        first: uint32,
        reports: mut<Reports>,
    ): boolean {
        const syntax: borrow<Syntax> = this.bindings.syntax();
        const claims: borrow<Contracts> = this.claims;
        const total = rowCount(formation.work().kinds.applications);
        for (let index = first; index < total; index += 1) {
            const application: Application | ConstructorUse = rowAt(formation.work().kinds.applications, index);
            if (!is<Application>(application)) {
                continue;
            }
            const target = application.target;
            const owner = application.owner;
            const parameters = typeParameters(syntax, syntax.definition(owner.position));
            if (parameters === null) {
                throw new Error("Missing constrained binder");
            }
            const count = application.last(syntax);
            if (!reports.admitWork(chargeConformance, count, syntax.span(target))) {
                return false;
            }
            const actuals = actualsOf(syntax, application, types, formation, reports);
            if (actuals === null) {
                continue;
            }
            let context: Environment | null = null;
            for (let slot = application.first(); slot < count; slot += 1) {
                const transfer = types.bounds.transferBound(owner, slot);
                const variable = types.parameter(owner, slot);
                const group = claims.groupIndex(variable);
                const operator = types.bounds.operatorAt(variable, 0) !== null;
                const needsValue =
                    transfer !== null ||
                    group !== null ||
                    operator ||
                    types.bounds.plainBound(owner, slot) ||
                    types.bounds.nonNullBound(owner, slot) ||
                    types.bounds.threadBound(owner, slot, shareable);
                if (!needsValue && !types.bounds.threadBound(owner, slot, sendable)) {
                    continue;
                }
                const binder = syntax.child(parameters, slot);
                const site = syntax.span(application.site(syntax, slot));
                const actual = actuals.at(slot);
                if (types.kind(actual).same(kindWildcard)) {
                    continue;
                }
                if (needsValue && types.kind(actual).same(kindVariable)) {
                    formation.substitutions.requirements().value(types, actual, inputPosition, reports, site);
                }
                const bounds = new ThreadBounds(syntax, types, formation.annotations);
                const input = new ThreadInput(actual, site);
                const parameter = new Variable(owner, slot, false);
                const valid =
                    !(needsValue && types.kind(actual).same(kindVoid)) &&
                    permitsValue(types, parameter, actual, reports, site);
                if (!valid || !permitsThreads(bounds, parameter, input, this.found, reports)) {
                    const code = valid ? issueSEND01 : issueBOUND01;
                    if (reports.stopped() || !reports.report(Finding.plain(code, site, syntax.span(binder)))) {
                        return false;
                    }
                    continue;
                }
                if (group === null && !operator) {
                    continue;
                }
                if (context === null) {
                    context = formation.substitutions.bind(types, owner, actuals, reports, syntax.span(target));
                    if (reports.stopped()) {
                        return false;
                    }
                    if (context === null) {
                        break;
                    }
                }
                const missing = missingOperator(
                    this.bindings,
                    types,
                    formation,
                    variable,
                    actual,
                    null,
                    context,
                    site,
                    reports,
                );
                if (
                    missing !== null &&
                    (reports.stopped() || !reports.report(Finding.plain(issueBOUND01, site, syntax.span(missing))))
                ) {
                    return false;
                }
                if (group === null) {
                    continue;
                }
                const required = claims.group(group);
                const receiver = types.kind(actual).same(kindNominal)
                    ? formation.annotations.get(syntax.definition(types.nominalOwner(actual).position))
                    : actual;
                if (receiver === null) {
                    throw new Error("Missing receiver declaration");
                }
                for (let position: uint32 = 0; position < required.count(); position += 1) {
                    if (!reports.admitWork(chargeConformance, 1, site)) {
                        return false;
                    }
                    const bound = claims.inGroup(required, position);
                    let search = new ClaimSearch(types, formation.substitutions, claims, reports, site);
                    if (search.find(receiver, actual, bound, null, context) === null) {
                        if (
                            reports.stopped() ||
                            !reports.report(Finding.plain(issueBOUND01, site, syntax.span(bound.head)))
                        ) {
                            return false;
                        }
                    }
                }
            }
        }
        return true;
    }
}
