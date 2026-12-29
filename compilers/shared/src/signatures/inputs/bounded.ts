import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import {
    BoundedInput,
    boundFresh,
    boundReceiver,
    categoryOwner,
    DeviceFact,
    Ends,
    Fails,
    FixedValue,
    ForeignFact,
    MarkerFact,
    Reenters,
    RuntimeRole,
    subjectInput,
    subjectWhole,
} from "../../source/facts.js";
import type { Item } from "../../source/items.js";
import { kindCallable, kindNominal, kindVoid } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { supportsCopy, explicitCopy } from "../../types/relations/relations.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import { ruleOf } from "./categories.js";
// The operation whose contract is made.
export class ExternalHead implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly signature: TypeId;
    // The class of a member.
    readonly owner: TypeId | null;
    readonly receiver: PassingMode | null;

    constructor(declaration: DeclarationId, signature: TypeId, owner: TypeId | null, receiver: PassingMode | null) {
        this.declaration = declaration;
        this.signature = signature;
        this.owner = owner;
        this.receiver = receiver;
    }
}

// The token is borrowed for one dynamic invocation. An ordinary copy of it
// could silently move the registration into a different invocation.
function token(bindings: Bindings, types: Types, type: TypeId, reports: mut<Reports>): boolean {
    if (!types.kind(type).same(kindNominal)) {
        return false;
    }
    const owner = types.nominalOwner(type);
    const rule = ruleOf(bindings, owner);
    if (rule === null || !rule.category.same(categoryOwner) || rule.finish) {
        return false;
    }
    return !supportsCopy(types, type, explicitCopy, reports, bindings.syntax().span(bindings.definition(owner)));
}

function compatible(item: Item, bound: BoundedInput): boolean {
    for (let i: uint32 = 0; i < item.count(); i += 1) {
        const row = item.at(i);
        const fact = row.fact;
        if (!row.subject.same(subjectWhole)) {
            continue;
        }
        if (is<DeviceFact | FixedValue | ForeignFact | MarkerFact | RuntimeRole>(fact)) {
            return false;
        }
        if (is<Reenters>(fact) && !fact.possible) {
            return false;
        }
        if (is<Fails>(fact) && fact.name === "fails" && !fact.possible && bound.same(boundFresh)) {
            return false;
        }
        if (is<Ends>(fact) && !fact.possible) {
            return false;
        }
    }
    return true;
}

export function boundedSignature(
    bindings: Bindings,
    types: Types,
    head: ExternalHead,
    item: Item,
    reports: mut<Reports>,
): boolean {
    const signature = head.signature;
    for (let i: uint32 = 0; i < item.count(); i += 1) {
        const row = item.at(i);
        const bound = row.fact;
        if (!is<BoundedInput>(bound)) {
            continue;
        }
        if (
            !row.subject.same(subjectInput) ||
            row.position !== 0 ||
            types.parameterCount(signature) !== 1 ||
            !types.kind(types.resultType(signature)).same(kindVoid) ||
            !compatible(item, bound)
        ) {
            return false;
        }
        const input = types.parameterType(signature, 0);
        const access = types.parameterAccess(signature, 0);
        if (
            !types.kind(input).same(kindCallable) ||
            types.callableOnce(input) ||
            !types.kind(types.resultType(input)).same(kindVoid)
        ) {
            return false;
        }
        if (bound.same(boundFresh)) {
            return (
                access.read() &&
                types.parameterCount(input) === 1 &&
                types.parameterAccess(input, 0).read() &&
                token(bindings, types, types.parameterType(input, 0), reports)
            );
        }
        const receiver = head.receiver;
        const owner = head.owner;
        return (
            bound.same(boundReceiver) &&
            access.owned() &&
            types.parameterCount(input) === 0 &&
            receiver !== null &&
            receiver.read() &&
            owner !== null &&
            token(bindings, types, owner, reports)
        );
    }
    return true;
}
