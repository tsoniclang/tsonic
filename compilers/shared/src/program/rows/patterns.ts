import { IdList } from "../../base/identity/list.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { move, type mut, type uint32 } from "../../platform/core.js";
import {
    kindAbsence,
    kindCallable,
    kindUnion,
    kindNominal,
    kindRecord,
    kindVariable,
} from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { sameConvention } from "../../types/relations/relations.js";
import type { TypeId, TypeRow, AliasUse } from "../../types/rows/type-rows.js";

// A union is sorted anew at each substitution. Only a unique nominal
// declaration identifies a varying tagged arm. In T | null the other
// arm follows from the absence arm even when T has no nominal head, as
// in { value: T } | null and T[] | null.
export function arm(types: Types, union: TypeId, source: TypeId): TypeId | null {
    if (!types.kind(union).same(kindUnion)) {
        return null;
    }
    const kind = types.kind(source);
    const count = types.memberCount(union);
    let found: TypeId | null = null;
    let ambiguous = false;
    for (let i: uint32 = 0; i < count; i += 1) {
        const item = types.member(union, i);
        if (item.same(source)) {
            return item;
        }
        const other = types.kind(item);
        const same =
            kind.same(kindNominal) &&
            other.same(kindNominal) &&
            types.nominalOwner(source).same(types.nominalOwner(item));
        if (
            same ||
            (count === 2 &&
                !kind.same(kindAbsence) &&
                (kind.same(kindVariable) ||
                    other.same(kindVariable) ||
                    (kind.same(other) && !kind.same(kindNominal))) &&
                types.kind(types.member(union, 1 - i)).same(kindAbsence))
        ) {
            // A later member may still be the exact match.
            ambiguous = found !== null;
            found = item;
        }
    }
    return ambiguous ? null : found;
}

// Match only positions that the comparison can relate. This is
// structural projection, with no solving of conditional or computed types.
export function argumentsOf(types: Types, pattern: TypeId, image: TypeId, matches: mut<PairIndex>): boolean {
    if (!types.open(pattern)) {
        return pattern.same(image);
    }
    const kind = types.kind(pattern);
    if (kind.same(kindVariable)) {
        const prior = matches.insert(pattern.position, 0, image.position);
        return prior === null || prior === image.position;
    }
    if (!kind.same(types.kind(image))) {
        return false;
    }
    if (kind.same(kindUnion)) {
        const count = types.memberCount(pattern);
        if (count !== types.memberCount(image)) {
            return false;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const member = types.member(pattern, i);
            const target = arm(types, image, member);
            if (target === null) {
                return false;
            }
            const back = arm(types, pattern, target);
            if (back === null || !back.same(member) || !argumentsOf(types, member, target, matches)) {
                return false;
            }
        }
        return true;
    }
    if (kind.same(kindCallable)) {
        if (!sameConvention(types, pattern, image)) {
            return false;
        }
        for (let i: uint32 = 0; i < types.parameterCount(pattern); i += 1) {
            if (!argumentsOf(types, types.parameterType(pattern, i), types.parameterType(image, i), matches)) {
                return false;
            }
        }
        return argumentsOf(types, types.resultType(pattern), types.resultType(image), matches);
    }
    if (kind.same(kindNominal)) {
        if (!types.nominalOwner(pattern).same(types.nominalOwner(image))) {
            return false;
        }
    } else if (kind.same(kindRecord)) {
        if (types.recordNames(pattern).set !== types.recordNames(image).set) {
            return false;
        }
    } else if (!kind.library()) {
        return false;
    }
    if (types.argumentCount(pattern) !== types.argumentCount(image)) {
        return false;
    }
    for (let i: uint32 = 0; i < types.argumentCount(pattern); i += 1) {
        if (!argumentsOf(types, types.argument(pattern, i), types.argument(image, i), matches)) {
            return false;
        }
    }
    return true;
}

export function declared(types: Types, source: TypeId): AliasUse | null {
    const use = types.aliasUses.application(source);
    if (use === null) {
        return null;
    }
    let matches = new PairIndex();
    if (!argumentsOf(types, use.template, source, matches) || matches.count() !== use.actuals.count) {
        return null;
    }
    for (let i: uint32 = 0; i < use.actuals.count; i += 1) {
        const variable = types.parameterAt(use.declaration, i);
        const value = variable === null ? null : matches.lookup(variable.position, 0);
        if (value === null || value !== types.argument(use.actuals, i).position) {
            return null;
        }
    }
    return use;
}

// The order in which a variable occurs in arms is independent of the
// order in which its owner declared it.
export function variables(types: Types, source: TypeId): IdList<TypeRow> {
    let positions = new IdList<TypeRow>();
    let matches = new PairIndex();
    if (!argumentsOf(types, source, source, matches)) {
        return move(positions);
    }
    for (let i: uint32 = 0; i < matches.count(); i += 1) {
        const type = new Id<TypeRow>(matches.leftAt(i));
        const current = types.variable(type);
        let index = positions.count();
        positions.append(type);
        while (index !== 0) {
            const before = positions.at(index - 1);
            const other = types.variable(before);
            if (
                other.declaration.same(current.declaration)
                    ? other.position < current.position
                    : other.declaration.position < current.declaration.position
            ) {
                break;
            }
            positions.replace(index, before);
            index -= 1;
        }
        positions.replace(index, type);
    }
    return move(positions);
}
