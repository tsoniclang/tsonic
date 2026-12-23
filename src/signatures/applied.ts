// The contract of one application of an external operation. The statements were read once, for the declaration. What they
// left to a type parameter is decided here, from the type that is given.
import { IdList } from "../base/id-list.js";
import { chargeSubstitution } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Bindings } from "../names/scopes.js";
import { type borrow, type ImplicitlyCopyable, move, type mut, type uint32 } from "../platform/core.js";
import { type ExternalRules, OperationRule, type RulesId } from "../source/external.js";
import type { Span } from "../source/span.js";
import { kindCallable, kindNever } from "../types/domains.js";
import type { Environment } from "../types/environments.js";
import type { Types } from "../types/formation.js";
import type { PassingMode, TypeId, TypeRange, TypeRow } from "../types/type-rows.js";
import { crossesLibrary, refusedClass } from "./categories.js";
import type { Headers } from "./completed.js";
import { has } from "./external.js";
import { Supply } from "./supply.js";

export class AppliedOperation implements ImplicitlyCopyable {
    readonly rules: RulesId;
    readonly receiver: PassingMode | null;
    readonly signature: TypeId;
    readonly enclosing: Environment | null;
    readonly callable: Environment | null;

    constructor(rules: RulesId, receiver: PassingMode | null, signature: TypeId, enclosing: Environment | null, callable: Environment | null) {
        this.rules = rules;
        this.receiver = receiver;
        this.signature = signature;
        this.enclosing = enclosing;
        this.callable = callable;
    }
}

function collect(types: Types, scope: Environment | null, actuals: mut<IdList<TypeRow>>): void {
    if (scope === null) return;
    const range: TypeRange = scope.actuals;
    for (let slot: uint32 = 0; slot < range.count; slot += 1) actuals.append(types.argument(range, slot));
}

// Why the operation cannot be used with these types, or null.
function refusal(bindings: Bindings, types: Types, rules: ExternalRules, actuals: IdList<TypeRow>, signature: TypeId): string | null {
    for (let slot: uint32 = 0; slot < rules.parameterCount(); slot += 1) {
        const called = rules.parameter(slot).called;
        if (called !== null && has(types, types.parameterType(signature, slot), kindCallable)) return called;
    }
    if (!rules.described) return null;
    for (let slot: uint32 = 0; slot < actuals.count(); slot += 1) {
        const actual = actuals.at(slot);
        if (types.open(actual) || crossesLibrary(bindings, types, actual)) continue;
        return "a library can only be given numbers, truth values, texts, handles, functions, and values made of these";
    }
    return null;
}

// Null if the work is refused.
export function appliedRules(bindings: Bindings, headers: mut<Headers>, operation: AppliedOperation, site: Span,
    reports: mut<Reports>): RulesId | null {
    const enclosing = operation.enclosing;
    const callable = operation.callable;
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
    const rules: borrow<ExternalRules> = headers.rules(operation.rules);
    const effects = rules.effects;
    let reason: string | null = effects.unsupported ?? refusedClass(bindings, types, actuals, reports, site);
    if (reports.stopped()) return null;
    reason = reason ?? refusal(bindings, types, rules, actuals, operation.signature);
    if (reason === null) {
        const lender = rules.receiver === null || rules.receiver.plain ? null : operation.receiver;
        const supplied = new Supply(operation.signature, lender, site).complete(types, reports);
        if (supplied === null) return null;
        if (!supplied) reason = "its result would hold a loan that no input gives";
    }
    const result = types.resultType(operation.signature);
    const ends = types.open(result) ? effects.ends : !types.kind(result).same(kindNever);
    if (reason === null && effects.ends !== null && ends !== null && effects.ends !== ends) {
        reason = ends ? "it is stated that it never ends, but it has a result here" : "it is stated that it can end, but it has no result here";
    }
    const closed = rules.applied(new OperationRule(effects.mayFail, ends, effects.independent, effects.condition, reason));
    return headers.apply(operation.rules, owner, domain, move(closed));
}
