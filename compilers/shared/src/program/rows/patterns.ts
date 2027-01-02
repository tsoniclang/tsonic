import { IdList } from "../../base/identity/list.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { move, type mut, type uint32 } from "../../platform/core.js";
import { kindCallable, kindUnion, kindNominal, kindRecord, kindVariable } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { sameConvention } from "../../types/relations/relations.js";
import type { TypeId, TypeRow, AliasUse } from "../../types/rows/type-rows.js";

// The order of a union can change under substitution. Keep both sides
// of the correspondence, so no two patterns can claim the same arm.
function pair(links: mut<PairIndex>, left: TypeId, right: TypeId): void {
    links.insert(left.position, 0, right.position);
    links.insert(right.position, 1, left.position);
}

function uniqueHead(types: Types, union: TypeId, side: uint32, source: TypeId, links: PairIndex): TypeId | null {
    const owner = types.nominalOwner(source);
    let found: TypeId | null = null;
    for (let i: uint32 = 0; i < types.memberCount(union); i += 1) {
        const item = types.member(union, i);
        if (
            links.lookup(item.position, side) === null &&
            types.kind(item).same(kindNominal) &&
            types.nominalOwner(item).same(owner)
        ) {
            if (found !== null) {
                return null;
            }
            found = item;
        }
    }
    return found;
}

export function arms(types: Types, pattern: TypeId, image: TypeId, matches: mut<PairIndex>): IdList<TypeRow> | null {
    if (!types.kind(pattern).same(kindUnion) || !types.kind(image).same(kindUnion)) {
        return null;
    }
    const count = types.memberCount(pattern);
    if (count !== types.memberCount(image)) {
        return null;
    }
    let links = new PairIndex();
    for (let i: uint32 = 0; i < count; i += 1) {
        const source = types.member(pattern, i);
        for (let j: uint32 = 0; j < count; j += 1) {
            if (source.same(types.member(image, j))) {
                pair(links, source, source);
                break;
            }
        }
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const source = types.member(pattern, i);
        if (
            links.lookup(source.position, 0) !== null ||
            !types.kind(source).same(kindNominal) ||
            uniqueHead(types, pattern, 0, source, links) === null
        ) {
            continue;
        }
        const target = uniqueHead(types, image, 1, source, links);
        if (target !== null) {
            pair(links, source, target);
        }
    }
    let last: TypeId | null = null;
    for (let i: uint32 = 0; i < count; i += 1) {
        const item = types.member(image, i);
        if (links.lookup(item.position, 1) === null) {
            if (last !== null) {
                return null;
            }
            last = item;
        }
    }
    let result = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const source = types.member(pattern, i);
        const index = links.lookup(source.position, 0);
        const target = index === null ? last : new Id<TypeRow>(index);
        if (target === null || !argumentsOf(types, source, target, matches)) {
            return null;
        }
        result.append(target);
    }
    return move(result);
}

function project(types: Types, pattern: TypeId, image: TypeId, member: TypeId, forward: boolean): TypeId | null {
    let matches = new PairIndex();
    const paired = arms(types, pattern, image, matches);
    if (paired !== null) {
        for (let i: uint32 = 0; i < paired.count(); i += 1) {
            const left = types.member(pattern, i);
            const right = paired.at(i);
            if (member.same(forward ? left : right)) {
                return forward ? right : left;
            }
        }
    }
    return null;
}

export function arm(types: Types, to: TypeId, from: TypeId, member: TypeId): TypeId | null {
    if (to.same(from)) {
        if (types.kind(to).same(kindUnion)) {
            for (let i: uint32 = 0; i < types.memberCount(to); i += 1) {
                if (types.member(to, i).same(member)) {
                    return member;
                }
            }
        }
        return null;
    }
    if (types.open(from)) {
        const found = project(types, from, to, member, true);
        if (found !== null || !types.open(to)) {
            return found;
        }
    }
    return project(types, to, from, member, false);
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
        return arms(types, pattern, image, matches) !== null;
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
