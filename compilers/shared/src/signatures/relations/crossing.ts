// Which types a library can be given for a type parameter.
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, is, type uint32 } from "../../platform/core.js";
import { subjectType, Takes } from "../../source/facts.js";
import {
    kindCallable,
    kindNever,
    kindNominal,
    kindStaticValue,
    kindUnion,
    kindVoid,
} from "../../types/domains/domains.js";
import { children } from "../../types/relations/substitution.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import { itemOf, plain } from "../inputs/categories.js";
import type { Headers } from "../contracts/completed.js";
import { FieldHeader } from "../types/publication.js";

const reasonPlain =
    "a library can only be given numbers, truth values, texts, handles and functions, also joined in a union. Records are not supported there yet";
const reasonFinish = "a library cannot be given a value that somebody has to finish";

// The type that a type parameter of a library gets.
export class Given implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly slot: uint32;
    readonly type: TypeId;

    constructor(owner: DeclarationId, slot: uint32, type: TypeId) {
        this.owner = owner;
        this.slot = slot;
        this.type = type;
    }
}

// What is stated about a type parameter of the declaration, or null.
function taken(bindings: Bindings, owner: DeclarationId, slot: uint32): Takes | null {
    const syntax = bindings.syntax();
    const position = itemOf(syntax, bindings.definition(owner));
    if (position === null) {
        return null;
    }
    const item = syntax.items.at(position);
    for (let at: uint32 = 0; at < item.count(); at += 1) {
        const row = item.at(at);
        if (row.subject.same(subjectType) && row.position === slot && is<Takes>(row.fact)) {
            return row.fact;
        }
    }
    return null;
}

// Somebody has to finish a value of the type, or one that is in it. The type arguments count, also where a class does not use them.
function owes(bindings: Bindings, headers: Headers, first: TypeId): boolean {
    const types = headers.types();
    let pending = new IdList<TypeRow>();
    let seen = new PairIndex();
    pending.append(first);
    while (pending.count() !== 0) {
        const type = pending.pop();
        if (seen.insert(type.position, 0, 0) !== null || types.kind(type).same(kindCallable)) {
            continue;
        }
        const parts = children(types.at(type).shape);
        if (parts !== null) {
            for (let slot: uint32 = 0; slot < parts.count; slot += 1) {
                pending.append(types.argument(parts, slot));
            }
        }
        if (!types.kind(type).same(kindNominal)) {
            continue;
        }
        const owner = types.nominalOwner(type);
        if (headers.requiresFinish(owner)) {
            return true;
        }
        if (seen.insert(owner.position, 1, 0) !== null) {
            continue;
        }
        for (let at: uint32 = 0; at < bindings.fieldCount(owner); at += 1) {
            const field = headers.at(bindings.fieldAt(owner, at));
            if (is<FieldHeader>(field) && field.access.value()) {
                pending.append(field.type);
            }
        }
    }
    return false;
}

// Why the library cannot be given this type here, or null. The author of a file answers for it, unless something is stated.
export function refusedType(bindings: Bindings, headers: Headers, given: Given, described: boolean): string | null {
    const type = given.type;
    const types = headers.types();
    const kind = types.kind(type);
    if (types.open(type) || kind.same(kindVoid) || kind.same(kindNever) || kind.same(kindStaticValue)) {
        return null;
    }
    const stated = taken(bindings, given.owner, given.slot);
    if (stated === null && !described) {
        return null;
    }
    if (stated !== null && stated.any) {
        return owes(bindings, headers, type) ? reasonFinish : null;
    }
    return refusedValue(bindings, headers, type, described);
}

// The same for a value that is copied. A function or a member of a union counts by itself, and so does each argument of a class
// of a library.
function refusedValue(bindings: Bindings, headers: Headers, type: TypeId, described: boolean): string | null {
    const types = headers.types();
    const kind = types.kind(type);
    if (kind.same(kindCallable)) {
        return null;
    }
    if (kind.same(kindUnion)) {
        for (let arm: uint32 = 0; arm < types.alternativeCount(type); arm += 1) {
            const reason = refusedValue(bindings, headers, types.alternative(type, arm), described);
            if (reason !== null) {
                return reason;
            }
        }
        return null;
    }
    if (!plain(bindings, types, type)) {
        return reasonPlain;
    }
    if (!kind.same(kindNominal)) {
        return null;
    }
    for (let slot: uint32 = 0; slot < types.argumentCount(type); slot += 1) {
        const reason = refusedType(
            bindings,
            headers,
            new Given(types.nominalOwner(type), slot, types.argument(type, slot)),
            described,
        );
        if (reason !== null) {
            return reason;
        }
    }
    return null;
}
