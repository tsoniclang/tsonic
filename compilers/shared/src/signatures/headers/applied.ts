// The contract of one application of an external operation. The statements were read once, for the declaration. What they
// left to a type parameter is decided here, from the type that is given.
import { chargeSubstitution } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { is, type borrow, type ImplicitlyCopyable, move, type mut, type uint32 } from "../../platform/core.js";
import { type ExternalRules, type RulesId } from "../../source/external.js";
import type { Span } from "../../source/span.js";
import { kindNever } from "../../types/domains/domains.js";
import type { Environment } from "../../types/rows/environments.js";
import { StaticCalculation, type PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import { carriesWork, refusedInput, refusedRest, Value } from "../descriptions/callbacks.js";
import type { Headers } from "../contracts/completed.js";
import { Given, refusedType } from "../relations/crossing.js";
import { Place } from "../types/publication.js";
import { Supply } from "../inputs/supply.js";

// The arguments of the class and those of the operation.
export class Actuals implements ImplicitlyCopyable {
    readonly enclosing: Environment | null;
    readonly callable: Environment | null;

    constructor(enclosing: Environment | null, callable: Environment | null) {
        this.enclosing = enclosing;
        this.callable = callable;
    }

    project(headers: mut<Headers>, template: TypeId, site: Span, reports: mut<Reports>): TypeId | null {
        if (!headers.types().open(template)) {
            const types = headers.types();
            return is<StaticCalculation>(types.at(template).shape)
                ? (types.calculations.answer(template) ?? template)
                : template;
        }
        const enclosing = this.enclosing;
        const outer = enclosing === null ? template : headers.project(enclosing, template, reports, site);
        const callable = this.callable;
        if (outer === null || callable === null || !headers.types().open(outer)) {
            return outer;
        }
        return headers.project(callable, outer, reports, site);
    }
}

export class AppliedOperation implements ImplicitlyCopyable {
    readonly rules: RulesId;
    readonly receiver: PassingMode | null;
    readonly signature: TypeId;
    readonly actuals: Actuals;

    constructor(rules: RulesId, receiver: PassingMode | null, signature: TypeId, actuals: Actuals) {
        this.rules = rules;
        this.receiver = receiver;
        this.signature = signature;
        this.actuals = actuals;
    }
}

// Why the operation cannot be used with the types of this environment, or null.
function refusal(bindings: Bindings, headers: Headers, described: boolean, scope: Environment | null): string | null {
    if (scope === null) {
        return null;
    }
    for (let slot: uint32 = 0; slot < scope.count; slot += 1) {
        const reason = refusedType(
            bindings,
            headers,
            new Given(scope.owner, slot, headers.types().argument(scope.actuals, slot)),
            described,
        );
        if (reason !== null) {
            return reason;
        }
    }
    return null;
}

// Why the operation cannot get the functions that it can get with these types, or null.
function refusedCallback(
    bindings: Bindings,
    headers: mut<Headers>,
    operation: AppliedOperation,
    site: Span,
    reports: mut<Reports>,
): string | null {
    const id = operation.rules;
    const signature = operation.signature;
    for (let slot: uint32 = 0; slot < headers.types().parameterCount(signature); slot += 1) {
        const access = headers.types().parameterAccess(signature, slot).local();
        const value = new Value(headers.types().parameterType(signature, slot), access, site);
        const reason = refusedInput(bindings, headers, value, headers.rules(id).parameter(slot).calls, reports);
        if (reason !== null || reports.stopped()) {
            return reason;
        }
    }
    if (headers.rules(id).effects.noResultCalls) {
        return null;
    }
    for (let index: uint32 = 0; index < headers.placeCount(id); index += 1) {
        const place = headers.place(id, index);
        const type = operation.actuals.project(headers, place.type, site, reports);
        if (type === null) {
            return null;
        }
        const number = place.number;
        const reason =
            number === null
                ? refusedRest(bindings, headers, new Place(null, type, place.access, place.given), site, reports)
                : refusedInput(
                      bindings,
                      headers,
                      new Value(type, place.access, site),
                      headers.rules(id).inputs.place(number),
                      reports,
                  );
        if (reason !== null || reports.stopped()) {
            return reason;
        }
    }
    return null;
}

// Null if the work is refused.
export function appliedRules(
    bindings: Bindings,
    headers: mut<Headers>,
    operation: AppliedOperation,
    site: Span,
    reports: mut<Reports>,
): RulesId | null {
    const enclosing = operation.actuals.enclosing;
    const callable = operation.actuals.callable;
    if (enclosing === null && callable === null) {
        return operation.rules;
    }
    const owner: uint32 = enclosing === null ? 0 : enclosing.domain + 1;
    const domain: uint32 = callable === null ? 0 : callable.domain + 1;
    const known = headers.applied(operation.rules, owner, domain);
    if (known !== null) {
        return known;
    }
    const types = headers.types();
    const outer: uint32 = enclosing === null ? 0 : enclosing.count;
    const inner: uint32 = callable === null ? 0 : callable.count;
    if (!reports.admitWork(chargeSubstitution, outer + inner + types.parameterCount(operation.signature), site)) {
        return null;
    }
    const effects = headers.rules(operation.rules).effects;
    let reason: string | null = effects.unsupported ?? refusedCallback(bindings, headers, operation, site, reports);
    if (reports.stopped()) {
        return null;
    }
    const table = headers.types();
    const rules: borrow<ExternalRules> = headers.rules(operation.rules);
    reason =
        reason ??
        refusal(bindings, headers, rules.described, enclosing) ??
        refusal(bindings, headers, rules.described, callable);
    if (reason === null) {
        const lender = rules.receiver === null || rules.receiver.plain ? null : operation.receiver;
        const supplied = new Supply(operation.signature, lender, site).complete(table, reports);
        if (supplied === null) {
            return null;
        }
        if (!supplied) {
            reason = "its result would hold a loan that no input gives";
        }
    }
    const result = table.resultType(operation.signature);
    const ends = table.open(result) ? effects.ends : !table.kind(result).same(kindNever);
    if (reason === null && effects.ends !== null && ends !== null && effects.ends !== ends) {
        reason = ends
            ? "it is stated that it never ends, but it has a result here"
            : "it is stated that it can end, but it has no result here";
    }
    const work = carriesWork(bindings, headers, result, site, reports);
    if (reports.stopped()) {
        return null;
    }
    const closed = rules.applied(effects.applied(ends, reason, work));
    return headers.apply(operation.rules, owner, domain, move(closed));
}
