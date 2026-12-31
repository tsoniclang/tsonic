import { PairIndex } from "../../base/identity/pair-index.js";
import { type borrow, Error, type ImplicitlyCopyable, is, type uint32 } from "../../platform/core.js";
import { appendRow, createList, popRow, rowCount } from "../../platform/list.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { fieldIndex } from "../../signatures/relations/shapes.js";
import { ClassHeader, FieldHeader } from "../../signatures/types/publication.js";
import {
    hasElements,
    insideAt,
    type Kind,
    kindArray,
    kindWord,
    kindCallable,
    kindInterface,
    kindNominal,
    kindRecord,
    kindSlice,
    kindUnion,
    kindUnsafeCell,
    produces,
} from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { Placing, PlacingPath } from "../../verify/state/evidence.js";

// Shared storage, and what still runs. It can be there after every loan.
export function lastingKind(kind: Kind): boolean {
    return kind.same(kindWord) || produces(kind);
}

// Any place can be behind such a loan, and any type inside of such a place. Only the object itself knows it.
function hides(types: Types, type: TypeId): boolean {
    return types.kind(type).same(kindInterface) || types.arbitrary(type);
}

function elementOf(types: Types, type: TypeId): TypeId | null {
    const kind = types.kind(type);
    const at: uint32 | null = kind.same(kindArray) ? 0 : insideAt(kind);
    return at === null ? null : types.argument(type, at);
}

// An unknown native layout can have a place outside its declared fields.
function openLender(headers: Headers, type: TypeId): boolean {
    const types = headers.types();
    if (!types.kind(type).same(kindNominal)) {
        return false;
    }
    const owner = types.nominalOwner(type);
    const header = headers.at(owner);
    if (!is<ClassHeader>(header) || header.rule === null) {
        return false;
    }
    return headers.lenders() === null || types.argumentCount(type) !== 0;
}

// Whether a loan of the type `seen` can refer to a place of the type `place`. What is not known counts as yes.
export function fits(bindings: Bindings, headers: Headers, place: TypeId, seen: TypeId): boolean {
    const types: borrow<Types> = headers.types();
    if (place.same(seen)) {
        return true;
    }
    const kind = types.kind(place);
    const other = types.kind(seen);
    if (hides(types, place) || hides(types, seen)) {
        return true;
    }
    // One function type can stand for another one.
    if (other.same(kindCallable) && kind.same(kindCallable)) {
        return true;
    }
    if (other.same(kindUnion)) {
        for (let position: uint32 = 0; position < types.partCount(seen); position += 1) {
            if (fits(bindings, headers, place, types.part(seen, position))) {
                return true;
            }
        }
    }
    if (kind.same(kindUnion)) {
        for (let position: uint32 = 0; position < types.partCount(place); position += 1) {
            if (fits(bindings, headers, types.part(place, position), seen)) {
                return true;
            }
        }
    }
    if (other.same(kindRecord)) {
        if (openLender(headers, place)) {
            return true;
        }
        if (!kind.same(kindRecord) && !kind.same(kindNominal)) {
            return false;
        }
        for (let position: uint32 = 0; position < types.partCount(seen); position += 1) {
            if (fieldIndex(bindings, headers, place, types.fieldName(seen, position)) === null) {
                return false;
            }
        }
        return true;
    }
    // A slice shows the elements of something else.
    return other.same(kindSlice) && hasElements(kind) && types.argument(place, 0).same(types.argument(seen, 0));
}

// A type that is a part of another one.
class Part implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly lasting: boolean;
    // It is not the whole.
    readonly proper: boolean;
    // A loan leads there.
    readonly behind: boolean;
    readonly interior: boolean;

    constructor(type: TypeId, lasting: boolean, proper: boolean, behind: boolean, interior: boolean) {
        this.type = type;
        this.lasting = lasting;
        this.proper = proper;
        this.behind = behind;
        this.interior = interior;
    }
}

// Where a place can be in a value of the type `outer` that a loan of the type `seen` refers to. `seen` is null if the type of the
// loan is not known.
export function placingOf(bindings: Bindings, headers: Headers, outer: TypeId, seen: TypeId | null): Placing {
    const types: borrow<Types> = headers.types();
    let holds = false;
    let lasts = false;
    let nested = false;
    let behind = false;
    let interior = false;
    let work: uint32 = 0;
    let known = new PairIndex();
    let pending = createList<Part>();
    appendRow(pending, new Part(outer, false, false, false, false));
    while (rowCount(pending) !== 0) {
        const part = popRow(pending);
        const first: uint32 = part.lasting ? 1 : 0;
        const second: uint32 = part.proper ? 2 : 0;
        const third: uint32 = part.behind ? 4 : 0;
        const fourth: uint32 = part.interior ? 8 : 0;
        const flags = first + second + third + fourth;
        if (known.insert(part.type.position, flags, 0) !== null) {
            continue;
        }
        work += 1;
        const kind = types.kind(part.type);
        const header = kind.same(kindNominal) ? headers.at(types.nominalOwner(part.type)) : null;
        let foreign = false;
        if (is<ClassHeader>(header) && header.rule !== null) {
            const lenders = headers.lenders();
            if (seen === null || lenders === null || openLender(headers, part.type)) {
                foreign = true;
            } else {
                // Include both a named source and one that can be any owner.
                for (let pass: uint32 = 0; pass < 2; pass += 1) {
                    let link = lenders.first(pass === 0 ? types.nominalOwner(part.type) : null);
                    while (link !== 0) {
                        work += 1;
                        const output = lenders.result(link);
                        if (output === null || types.open(output)) {
                            foreign = true;
                            break;
                        }
                        appendRow(pending, new Part(output, true, true, part.behind, true));
                        link = lenders.next(link);
                    }
                }
            }
        }
        const unknown = hides(types, part.type);
        const matches = seen === null || foreign || fits(bindings, headers, part.type, seen);
        if (unknown || (part.behind && matches)) {
            behind = true;
        }
        if (unknown || foreign || (part.interior && matches)) {
            interior = true;
        }
        if (!part.behind && matches) {
            holds = true;
            if (part.lasting || foreign) {
                lasts = true;
            }
            if (part.proper) {
                nested = true;
            }
        }
        const lasting = part.lasting || lastingKind(kind) || (is<ClassHeader>(header) && header.reference);
        if (kind.same(kindUnion) || kind.same(kindRecord)) {
            for (let position: uint32 = 0; position < types.partCount(part.type); position += 1) {
                appendRow(
                    pending,
                    new Part(types.part(part.type, position), lasting, true, part.behind, part.interior),
                );
            }
            continue;
        }
        const element = lastingKind(kind) ? types.argument(part.type, 0) : elementOf(types, part.type);
        if (element !== null) {
            appendRow(
                pending,
                new Part(element, lasting, true, part.behind, part.interior || kind.same(kindUnsafeCell)),
            );
        }
        if (header === null) {
            continue;
        }
        const owner = types.nominalOwner(part.type);
        for (let position: uint32 = 0; position < bindings.fieldCount(owner); position += 1) {
            const id = bindings.fieldAt(owner, position);
            const field = headers.at(id);
            if (!is<FieldHeader>(field)) {
                throw new Error("Expected the header of a field");
            }
            const type = headers.component(part.type, id);
            if (type === null) {
                return new Placing(true, true, true, new PlacingPath(true, true), work);
            }
            // What a loan refers to is somewhere else.
            const own = field.access.value();
            appendRow(pending, new Part(type, own && lasting, own, !own || part.behind, part.interior));
        }
    }
    return new Placing(holds, lasts, nested, new PlacingPath(behind, interior), work);
}
