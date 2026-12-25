import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { Error, type mut, type uint32 } from "../../platform/core.js";
import type { Types } from "../../types/formation/formation.js";
import type { ResultBinding } from "../../types/rows/origins.js";
import { Implementation } from "../../types/relations/substitution.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { SignatureFormation } from "../types/annotations.js";
import type { Members } from "../contracts/completed.js";
import { Contract } from "../contracts/contracts.js";

// The receiver of the interface is the first input of the function.
function sameOrigins(required: ResultBinding, given: ResultBinding): boolean {
    if (!required.access.same(given.access) || required.count() !== given.count()) return false;
    for (let slot: uint32 = 0; slot < required.count(); slot += 1) {
        const wanted = required.at(slot);
        const found = given.at(slot);
        const position: uint32 = wanted.parameter === null ? 0 : wanted.parameter + 1;
        if (found.parameter === null || found.parameter !== position || !wanted.access.same(found.access)
            || wanted.fieldCount() !== 0 || found.fieldCount() !== 0) return false;
    }
    return true;
}

// Whether the function does what the interface asks for, with the receiver as its first input.
function answers(types: Types, required: TypeId, given: TypeId): boolean {
    const count = types.parameterCount(required);
    if (types.parameterCount(given) !== count + 1 || !types.parameterAccess(given, 0).read()) return false;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        if (!types.parameterType(required, slot).same(types.parameterType(given, slot + 1))
            || !types.parameterAccess(required, slot).same(types.parameterAccess(given, slot + 1))) return false;
    }
    return types.resultType(required).same(types.resultType(given))
        && sameOrigins(types.resultBinding(required), types.resultBinding(given));
}

function annotated(bindings: Bindings, formation: SignatureFormation, id: DeclarationId): TypeId {
    const type = formation.annotations.get(bindings.definition(id));
    if (type === null) throw new Error("Unfinished declaration of the language");
    return type;
}

// The interface for the first input of a function: `Indexed<T>` for `source: T[]`.
function claimOf(bindings: Bindings, types: mut<Types>, formation: mut<SignatureFormation>, id: DeclarationId,
    reports: mut<Reports>): Contract | null {
    const owner = bindings.indexed();
    if (owner === null) throw new Error("Missing interface of the language");
    const site = bindings.nameNode(id);
    const receiver = types.parameterType(annotated(bindings, formation, id), 0);
    let inputs = new IdList<TypeRow>();
    inputs.append(types.argument(receiver, 0));
    const match = new Implementation(annotated(bindings, formation, owner), receiver);
    const environment = formation.substitutions.implementation(types, match, inputs, reports, bindings.syntax().span(site));
    return environment === null ? null : new Contract(site, site, receiver, environment);
}

// The types of the language have no list behind `implements`. The functions in its source stand for them, one after another
// for each requirement of `Indexed`. False if the work is refused.
export function provide(bindings: Bindings, types: mut<Types>, formation: mut<SignatureFormation>, members: mut<Members>,
    reports: mut<Reports>): boolean {
    const owner = bindings.indexed();
    if (owner === null) return true;
    const syntax = bindings.syntax();
    let end = owner.position + 1;
    while (end < bindings.count() && syntax.belongsTo(end, owner.position)) end += 1;
    const count = end - owner.position - 1;
    for (let first = end; first < bindings.count(); first += count) {
        const leader = claimOf(bindings, types, formation, bindings.declarationAt(first), reports);
        if (leader === null) return false;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const id = bindings.declarationAt(first + slot);
            const required = bindings.declarationAt(owner.position + 1 + slot);
            const claim = claimOf(bindings, types, formation, id, reports);
            if (claim === null) return false;
            const site = syntax.span(claim.site);
            const template = annotated(bindings, formation, required);
            const wanted = formation.substitutions.project(types, claim.environment, template, reports, site);
            if (wanted === null) return false;
            const given = annotated(bindings, formation, id);
            if (!types.kind(claim.receiver).same(types.kind(leader.receiver)) || !answers(types, wanted, given)) {
                throw new Error("A function of the language does not fit its interface");
            }
            members.conformance.implement(leader.head, required, id, false);
        }
        members.contracts.provide(leader, bindings.declarationAt(first));
    }
    return true;
}
