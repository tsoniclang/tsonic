import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { issueEXTERNAL02 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { typeParameterCount } from "../../names/bindings/inputs.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import { HiddenStorage } from "../../source/facts.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { kindNominal, kindVariable } from "../../types/domains/domains.js";
import { StaticInput } from "../../types/formation/bounds.js";
import type { Types } from "../../types/formation/formation.js";
import { children, Signature, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import { fieldElement, itemOf, plain, ruleOf, uniformField } from "./categories.js";
import type { Annotations } from "./type-syntax.js";

// The type parameters of the class that stand in this type.
function used(types: Types, field: TypeId, owner: DeclarationId, found: mut<PairIndex>): void {
    let pending = new IdList<TypeRow>();
    pending.append(field);
    while (pending.count() !== 0) {
        const type = pending.pop();
        const shape = types.at(type).shape;
        if (types.kind(type).same(kindVariable)) {
            const variable = types.variable(type);
            if (variable.declaration.same(owner)) {
                found.insert(variable.position, 0, 0);
            }
        }
        if (is<Signature>(shape)) {
            pending.append(shape.result);
        }
        const parts = children(shape);
        if (parts === null) {
            continue;
        }
        for (let slot: uint32 = 0; slot < parts.count; slot += 1) {
            pending.append(types.argument(parts, slot));
        }
    }
}

function copiedField(types: Types, type: TypeId): boolean {
    if (!types.kind(type).same(kindNominal)) {
        return false;
    }
    const grant = types.nominalCapability(type);
    return grant !== null && grant.implicit() && types.bounds.plainClass(types.nominalOwner(type));
}

function storage(bindings: Bindings, types: mut<Types>, owner: DeclarationId, found: PairIndex): boolean {
    const syntax: borrow<Syntax> = bindings.syntax();
    const node = bindings.definition(owner);
    const place = itemOf(syntax, node);
    if (place === null) {
        return false;
    }
    const item = syntax.items.at(place);
    const count = typeParameterCount(syntax, node);
    for (let i: uint32 = 0; i < item.count(); i += 1) {
        const row = item.at(i);
        if (!is<HiddenStorage>(row.fact)) {
            continue;
        }
        const slot = row.position;
        if (slot >= count || is<StaticInput>(types.bounds.domain(owner, slot)) || found.lookup(slot, 0) !== null) {
            return false;
        }
        if (!types.bounds.declareStorage(owner, slot, row.fact)) {
            return false;
        }
    }
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        if (is<StaticInput>(types.bounds.domain(owner, slot)) || found.lookup(slot, 0) !== null) {
            continue;
        }
        if (types.bounds.storage(owner, slot) === null) {
            return false;
        }
    }
    return true;
}

// A copy of a value is made field by field, so each field has to be one that the platform can
// copy too. Account for every remaining argument through the description.
function checkFields(
    bindings: Bindings,
    types: mut<Types>,
    annotations: Annotations,
    owner: DeclarationId,
    reports: mut<Reports>,
): boolean {
    const rule = ruleOf(bindings, owner);
    if (rule === null) {
        return true;
    }
    const syntax: borrow<Syntax> = bindings.syntax();
    const name = syntax.span(bindings.nameNode(owner));
    let found = new PairIndex();
    for (let at: uint32 = 0; at < bindings.fieldCount(owner); at += 1) {
        const node = bindings.definition(bindings.fieldAt(owner, at));
        const type = annotations.get(node);
        if (type === null) {
            return true;
        }
        used(types, type, owner, found);
        const place = itemOf(syntax, node);
        const said: uint32 = place === null ? 0 : syntax.items.at(place).count();
        const element = fieldElement(types, type);
        const variable = types.kind(element).same(kindVariable) && types.variable(element).declaration.same(owner);
        if (said === 0 || (rule.device !== null && uniformField(syntax, node))) {
            if (!rule.copied() || variable || plain(bindings, types, element) || copiedField(types, element)) {
                continue;
            }
        }
        if (!reports.report(Finding.plain(issueEXTERNAL02, syntax.span(node), name))) {
            return false;
        }
    }
    return (
        storage(bindings, types, owner, found) ||
        reports.report(Finding.plain(issueEXTERNAL02, syntax.span(bindings.definition(owner)), null))
    );
}

export function checkContents(
    bindings: Bindings,
    types: mut<Types>,
    annotations: Annotations,
    reports: mut<Reports>,
): boolean {
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        if (!checkFields(bindings, types, annotations, id, reports)) {
            return false;
        }
    }
    return true;
}
