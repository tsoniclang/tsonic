// The contract of one application of an external operation. The statements were read once, for the declaration. What they
// left to a type parameter is decided here, from the type that is given.
import { IdList } from "../base/id-list.js";
import { chargeSubstitution } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Bindings } from "../names/scopes.js";
import { type borrow, type ImplicitlyCopyable, move, type mut, type uint32 } from "../platform/core.js";
import { type ExternalRules, OperationRule, type RulesId } from "../source/external.js";
import type { Span } from "../source/span.js";
import { kindNever } from "../types/domains.js";
import type { Environment } from "../types/environments.js";
import type { Types } from "../types/formation.js";
import type { PassingMode, TypeId, TypeRange, TypeRow } from "../types/type-rows.js";
import { refusedInput, refusedRest, Value } from "./callbacks.js";
import { crossesLibrary, refusedClass } from "./categories.js";
import type { Headers } from "./completed.js";
import { Place } from "./publication.js";
import { Supply } from "./supply.js";

// The arguments of the class and those of the operation.
export class Actuals implements ImplicitlyCopyable {
    readonly enclosing: Environment | null;
    readonly callable: Environment | null;

    constructor(enclosing: Environment | null, callable: Environment | null) {
        this.enclosing = enclosing;
        this.callable = callable;
    }

    project(headers: mut<Headers>, template: TypeId, site: Span, reports: mut<Reports>): TypeId | null {
        if (!headers.types().open(template)) return template;
        const enclosing = this.enclosing;
        const outer = enclosing === null ? template : headers.project(enclosing, template, reports, site);
        const callable = this.callable;
        if (outer === null || callable === null || !headers.types().open(outer)) return outer;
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

function collect(types: Types, scope: Environment | null, actuals: mut<IdList<TypeRow>>): void {
    if (scope === null) return;
    const range: TypeRange = scope.actuals;
    for (let slot: uint32 = 0; slot < range.count; slot += 1) actuals.append(types.argument(range, slot));
}

// Why the operation cannot be used with these types, or null.
function refusal(bindings: Bindings, types: Types, rules: ExternalRules, actuals: IdList<TypeRow>): string | null {
    if (!rules.described) return null;
    for (let slot: uint32 = 0; slot < actuals.count(); slot += 1) {
        const actual = actuals.at(slot);
        if (types.open(actual) || crossesLibrary(bindings, types, actual)) continue;
        return "a library can only be given numbers, truth values, texts, handles, functions, and values made of these";
    }
    return null;
}

// Why the operation cannot get the functions that it can get with these types, or null.
function refusedCallback(bindings: Bindings, headers: mut<Headers>, operation: AppliedOperation, site: Span, reports: mut<Reports>): string | null {
    const id = operation.rules;
    const signature = operation.signature;
    for (let slot: uint32 = 0; slot < headers.types().parameterCount(signature); slot += 1) {
        const access = headers.types().parameterAccess(signature, slot).local();
        const value = new Value(headers.types().parameterType(signature, slot), access, site);
        const reason = refusedInput(bindings, headers, value, headers.rules(id).parameter(slot).calls, reports);
        if (reason !== null || reports.stopped()) return reason;
    }
    for (let index: uint32 = 0; index < headers.placeCount(id); index += 1) {
        const place = headers.place(id, index);
        const type = operation.actuals.project(headers, place.type, site, reports);
        if (type === null) return null;
        const number = place.number;
        const reason = number === null ? refusedRest(bindings, headers, new Place(null, type, place.access, place.given), site, reports)
            : refusedInput(bindings, headers, new Value(type, place.access, site), headers.rules(id).inputs.place(number), reports);
        if (reason !== null || reports.stopped()) return reason;
    }
    return null;
}

// Null if the work is refused.
export function appliedRules(bindings: Bindings, headers: mut<Headers>, operation: AppliedOperation, site: Span,
    reports: mut<Reports>): RulesId | null {
    const enclosing = operation.actuals.enclosing;
    const callable = operation.actuals.callable;
    if (enclosing === null && callable === null) return operation.rules;
    const owner: uint32 = enclosing === null ? 0 : enclosing.domain + 1;
    const domain: uint32 = callable === null ? 0 : callable.domain + 1;
    const known = headers.applied(operation.rules, owner, domain);
    if (known !== null) return known;
    const types = headers.types();
    let actuals = new IdList<TypeRow>();
    collect(types, enclosing, actuals);
    collect(types, callable, actuals);
    if (!reports.admitWork(chargeSubstitution, actuals.count() + types.parameterCount(operation.signature), site)) return null;
    const effects = headers.rules(operation.rules).effects;
    let reason: string | null = effects.unsupported ?? refusedClass(bindings, types, actuals, reports, site);
    if (reports.stopped()) return null;
    reason = reason ?? refusedCallback(bindings, headers, operation, site, reports);
    if (reports.stopped()) return null;
    const table = headers.types();
    const rules: borrow<ExternalRules> = headers.rules(operation.rules);
    reason = reason ?? refusal(bindings, table, rules, actuals);
    if (reason === null) {
        const lender = rules.receiver === null || rules.receiver.plain ? null : operation.receiver;
        const supplied = new Supply(operation.signature, lender, site).complete(table, reports);
        if (supplied === null) return null;
        if (!supplied) reason = "its result would hold a loan that no input gives";
    }
    const result = table.resultType(operation.signature);
    const ends = table.open(result) ? effects.ends : !table.kind(result).same(kindNever);
    if (reason === null && effects.ends !== null && ends !== null && effects.ends !== ends) {
        reason = ends ? "it is stated that it never ends, but it has a result here" : "it is stated that it can end, but it has no result here";
    }
    const closed = rules.applied(new OperationRule(effects.mayFail, ends, effects.independent, effects.condition, reason));
    return headers.apply(operation.rules, owner, domain, move(closed));
}
