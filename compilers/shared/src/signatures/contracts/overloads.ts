import { beside, nameId, spelling, type DeclarationId } from "../../names/declarations/declaration.js";
import { is, Error, move, type mut, type uint32 } from "../../platform/core.js";
import { Constructor, Routine } from "../../syntax/nodes/declaration.js";
import { typeParameterCount } from "../../names/bindings/inputs.js";
import { SelfType, type TypeId } from "../../types/rows/type-rows.js";
import { issueAST05, issueBIND01, issueOP02, issueOP03 } from "../../diagnostics/codes.js";
import { kindAbsence, kindNominal, kindUnion, kindVoid } from "../../types/domains/domains.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Types } from "../../types/formation/formation.js";
import { Renaming } from "../../types/relations/substitution.js";
import { SignatureFormation } from "../types/annotations.js";

import { routineMethod, routineRequirement, routineStaticMethod } from "../../syntax/tokens/declaration-roles.js";
import {
    slotClone,
    slotIndex,
    slotIndexMut,
    slotDeref,
    slotDerefMut,
    slotIterate,
    slotNext,
} from "../../syntax/tokens/operators.js";
import { IdList } from "../../base/identity/list.js";
import type { TypeRow } from "../../types/rows/type-rows.js";
import { chargeHeaders } from "../../diagnostics/dimensions.js";

function validSlot(
    bindings: Bindings,
    types: Types,
    method: DeclarationId,
    signature: TypeId,
    reports: mut<Reports>,
): boolean {
    const syntax = bindings.syntax();
    const definition = bindings.definition(method);
    const owner = bindings.parent(method);
    if (owner === null) {
        throw new Error("Operator outside a class");
    }
    const name = syntax.span(bindings.nameNode(method));
    const containing = syntax.span(bindings.nameNode(owner));
    const routine = syntax.production(definition);
    if (!is<Routine>(routine)) {
        throw new Error("Expected operator method");
    }
    const required = routine.modifiers.role.same(routineRequirement);
    if (
        (!required && !routine.modifiers.role.same(routineStaticMethod)) ||
        routine.modifiers.restricted ||
        types.parameterCount(signature) !== 2 ||
        types.hasNonReadInput(signature)
    ) {
        return reports.report(Finding.plain(issueOP02, name, containing));
    }
    for (let slot: uint32 = 0; slot < 2; slot += 1) {
        const type = types.parameterType(signature, slot);
        const shape = types.at(type).shape;
        if (required && is<SelfType>(shape) && shape.owner.same(owner)) {
            return true;
        }
        if (!required && types.kind(type).same(kindNominal) && types.nominalOwner(type).position === owner.position) {
            return true;
        }
    }
    return reports.report(Finding.plain(issueOP03, name, containing));
}

function includesNull(types: Types, result: TypeId): boolean {
    for (let i: uint32 = 0; i < types.memberCount(result); i += 1) {
        if (types.kind(types.member(result, i)).same(kindAbsence)) {
            return true;
        }
    }
    return false;
}

// A nullable result may carry only shared loans of the stored source.
function yieldsSource(types: Types, signature: TypeId): boolean {
    const origins = types.resultBinding(signature);
    if (origins.access.mutable()) {
        return false;
    }
    for (let i: uint32 = 0; i < origins.count(); i += 1) {
        const row = origins.at(i);
        if (row.stored === null || row.access.mutable()) {
            return false;
        }
    }
    return true;
}

function lendsSelf(types: Types, signature: TypeId, cursor: boolean): boolean {
    const origins = types.resultBinding(signature);
    for (let i: uint32 = 0; i < origins.count(); i += 1) {
        if (origins.at(i).parameter !== null || (cursor && origins.at(i).access.mutable())) {
            return false;
        }
    }
    return origins.count() !== 0;
}

// Resolve the written key once at binding. A computed method is never an ordinary member.
function validHook(
    bindings: Bindings,
    types: Types,
    formation: SignatureFormation,
    method: DeclarationId,
    signature: TypeId,
): boolean {
    const syntax = bindings.syntax();
    const definition = bindings.definition(method);
    const routine = syntax.production(definition);
    const owner = bindings.parent(method);
    const group = bindings.operatorMethod(method);
    if (!is<Routine>(routine) || owner === null || group === null) {
        throw new Error("Missing computed declaration");
    }
    const requirement = routine.modifiers.role.same(routineRequirement);
    if (
        requirement &&
        (group.family.count() !== 1 ||
            (group.slot.position !== slotIterate.position && group.slot.position !== slotNext.position))
    ) {
        return false;
    }
    if (
        (!requirement && !routine.modifiers.role.same(routineMethod)) ||
        routine.modifiers.restricted ||
        routine.modifiers.suspension !== null ||
        bindings.quotedCount(method) !== 0 ||
        bindings.restSlot(method) !== null
    ) {
        return false;
    }
    const key = group.slot.position;
    const indexed = key === slotIndex.position || key === slotIndexMut.position;
    const count: uint32 = indexed ? 1 : 0;
    if (types.parameterCount(signature) !== count || types.hasNonReadInput(signature)) {
        return false;
    }
    const writes = key === slotIndexMut.position || key === slotDerefMut.position;
    const receiver = formation.annotations.receiverAccess(syntax, definition);
    if (writes || key === slotNext.position ? !receiver.mutable() : !receiver.read()) {
        return false;
    }
    const result = types.resultType(signature);
    const mode = types.resultBinding(signature).access;
    if (types.kind(result).same(kindVoid)) {
        return false;
    }
    if (key === slotClone.position) {
        const grant = types.bounds.nominal(owner);
        const self = formation.annotations.get(bindings.definition(owner));
        return (
            mode.value() &&
            self !== null &&
            result.same(self) &&
            !bindings.hasReferenceDecorator(owner) &&
            grant !== null &&
            !grant.implicit() &&
            group.family.count() === 1 &&
            bindings.typeCount(method) === 0
        );
    }
    if (key === slotNext.position) {
        return types.kind(result).same(kindUnion) && includesNull(types, result) && yieldsSource(types, signature);
    }
    if (includesNull(types, result) || !lendsSelf(types, signature, key === slotIterate.position)) {
        return false;
    }
    if (key === slotIterate.position) {
        return mode.value();
    }
    return writes ? mode.mutable() : mode.read();
}

// Project the read key and element into the write method's binder environment.
function paired(
    bindings: Bindings,
    types: mut<Types>,
    formation: mut<SignatureFormation>,
    method: DeclarationId,
    reports: mut<Reports>,
): boolean {
    const owner = bindings.parent(method);
    const group = bindings.operatorMethod(method);
    if (owner === null || group === null) {
        throw new Error("Missing projection owner");
    }
    const key = group.slot.position;
    if (key !== slotIndexMut.position && key !== slotDerefMut.position) {
        return true;
    }
    const partner = key === slotIndexMut.position ? slotIndex : slotDeref;
    const family = bindings.operatorFamily(owner, partner);
    const own = formation.annotations.get(bindings.definition(method));
    if (family === null || own === null) {
        return false;
    }
    const arity = bindings.typeCount(method);
    const site = bindings.syntax().span(bindings.nameNode(method));
    if (!reports.admitWork(chargeHeaders, family.count() + arity, site)) {
        return false;
    }
    let variables = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < arity; i += 1) {
        variables.append(types.parameter(method, i));
    }
    for (let i: uint32 = 0; i < family.count(); i += 1) {
        const read = bindings.overload(family, i);
        const other = formation.annotations.get(bindings.definition(read));
        if (
            other === null ||
            bindings.typeCount(read) !== arity ||
            types.parameterCount(other) !== types.parameterCount(own)
        ) {
            continue;
        }
        if (formation.work().kinds.shape(method) !== formation.work().kinds.shape(read)) {
            continue;
        }
        const rename = new Renaming(read, method, arity);
        const domain = formation.substitutions.renamedDomain(types, rename, other, reports, site);
        if (domain === null) {
            return false;
        }
        if (domain !== types.domain(own)) {
            continue;
        }
        const environment = types.environment(read, variables, null);
        const element = types.resultType(other);
        const result = formation.substitutions.project(types, environment, element, reports, site);
        if (result !== null && result.same(types.resultType(own))) {
            formation.pair(method, read);
            return true;
        }
    }
    return false;
}

function validComputed(
    bindings: Bindings,
    types: mut<Types>,
    formation: mut<SignatureFormation>,
    method: DeclarationId,
    reports: mut<Reports>,
): boolean {
    const signature = formation.annotations.get(bindings.definition(method));
    const owner = bindings.parent(method);
    const group = bindings.operatorMethod(method);
    if (signature === null || owner === null || group === null) {
        return true;
    }
    if (group.slot.operation !== null) {
        return validSlot(bindings, types, method, signature, reports);
    }
    if (
        validHook(bindings, types, formation, method, signature) &&
        paired(bindings, types, formation, method, reports)
    ) {
        return true;
    }
    const site = bindings.syntax().span(bindings.nameNode(method));
    return reports.report(Finding.plain(issueOP02, site, bindings.syntax().span(bindings.nameNode(owner))));
}

function propertyConflict(bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
    const owner = bindings.parent(id);
    if (owner === null || bindings.operatorMethod(id) !== null) {
        return false;
    }
    const syntax = bindings.syntax();
    if (beside(syntax.production(bindings.definition(id))) || spelling(syntax, bindings.nameNode(id)) !== "value") {
        return false;
    }
    const read = bindings.operatorFamily(owner, slotDeref) ?? bindings.operatorFamily(owner, slotDerefMut);
    if (read === null) {
        return false;
    }
    reports.report(
        Finding.plain(issueOP02, syntax.span(bindings.nameNode(id)), syntax.span(bindings.nameNode(read.first))),
    );
    return true;
}

const quotedOnly = "A call cannot choose between functions that differ only in an ast parameter.";

// A private constructor of a displaced class only suppresses implicit construction.
// Its signature participates in overload checks on the targets selecting the class.
export function checkOverloads(
    bindings: Bindings,
    types: mut<Types>,
    formation: mut<SignatureFormation>,
    reports: mut<Reports>,
): boolean {
    const syntax = bindings.syntax();
    let families = new PairIndex();
    let sizes = new PairIndex();
    let signatures = new PairIndex();
    let operators = new PairIndex();
    let members = new PairIndex();
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        const definition = bindings.definition(id);
        const kind = syntax.production(definition);
        if (propertyConflict(bindings, id, reports) && reports.stopped()) {
            return false;
        }
        if (!is<Routine>(kind) && !is<Constructor>(kind)) {
            continue;
        }
        if (is<Constructor>(kind) && kind.restricted && syntax.outlined(definition)) {
            continue;
        }
        const operator = is<Routine>(kind) ? bindings.operatorMethod(id) : null;
        const member = operator === null && bindings.parent(id) !== null;
        if (member && bindings.siblings(id).count() === 1) {
            continue;
        }
        const callable = formation.annotations.get(definition);
        if (callable === null) {
            continue;
        }
        const name = bindings.nameNode(id);
        const arity = typeParameterCount(syntax, definition);
        if (operator !== null && !validComputed(bindings, types, formation, id, reports)) {
            return false;
        }
        const shape = formation.work().kinds.shape(id);
        const prior = member
            ? members.insert(bindings.siblings(id).first.position, shape, position)
            : operator === null
              ? families.insert(nameId(syntax, name).position, shape, position)
              : operators.insert(operator.family.first.position, shape, position);
        const shaped = prior ?? position;
        // An `ast` parameter counts in a call, so functions with other numbers of parameters are different.
        const quoted = bindings.quotedCount(id);
        const written = types.parameterCount(callable) + quoted;
        const group = sizes.insert(shaped, written, position) ?? position;
        const rename = new Renaming(id, bindings.declarationAt(group), arity);
        const domain = formation.substitutions.renamedDomain(types, rename, callable, reports, syntax.span(name));
        if (domain === null) {
            return false;
        }
        const previous = signatures.insert(group, domain, position);
        if (previous !== null) {
            const first = bindings.nameNode(bindings.declarationAt(previous));
            const finding =
                quoted === 0
                    ? Finding.plain(issueBIND01, syntax.span(name), syntax.span(first))
                    : Finding.hinted(issueAST05, syntax.span(name), syntax.span(first), quotedOnly);
            if (!reports.report(move(finding))) {
                return false;
            }
        }
    }
    return true;
}
