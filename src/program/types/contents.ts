import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { type borrow, move, type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { kindBlock, kindUnsafeCell, kindAtomic, kindWord, kindArray, kindGuard, kindMutex, kindNominal, kindShared, kindRecord, kindUnion, kindWeak, kindVoid, grows,
    produces } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Layouts } from "./layouts.js";

// What a value of the type holds directly.
export function inside(headers: Headers, layouts: Layouts, type: TypeId, weak: boolean): IdList<TypeRow> {
    const types: borrow<Types> = headers.types();
    const kind = types.kind(type);
    let found = new IdList<TypeRow>();
    if (kind.same(kindNominal) || kind.same(kindRecord)) {
        const count = layouts.fieldCount(headers, type);
        for (let position: uint32 = 0; position < count; position += 1) {
            const field = layouts.field(headers, type, position);
            if (field.content.owned()) found.append(field.type);
        }
        for (let slot: uint32 = 0; slot < types.argumentCount(type); slot += 1) {
            const storage = types.hiddenArgument(type, slot);
            if (storage === null || !storage.present()) continue;
            const part = types.argument(type, slot);
            if (!types.kind(part).same(kindVoid)) found.append(part);
        }
    } else if (kind.same(kindUnion)) {
        const count = types.alternativeCount(type);
        for (let position: uint32 = 0; position < count; position += 1) found.append(types.alternative(type, position));
    } else if (kind.same(kindArray)) {
        if (!types.emptyExtent(types.extent(type))) found.append(types.argument(type, 0));
    } else if (grows(kind) || kind.same(kindBlock) || kind.same(kindUnsafeCell)) {
        for (let slot: uint32 = 0; slot < types.argumentCount(type); slot += 1) found.append(types.argument(type, slot));
    } else if (kind.same(kindShared) || kind.same(kindMutex) || kind.same(kindAtomic) || kind.same(kindWord) || produces(kind)
        || (weak && (kind.same(kindWeak) || kind.same(kindGuard)))) {
        found.append(types.argument(type, 0));
    }
    return move(found);
}

// The types of everything that a value of a type owns, each once, and the type itself first. A weak reference does not own
// what it refers to. With `owing` only the parts that somebody has to finish follow the type.
export class Contents {
    private seen: PairIndex;
    private types: IdList<TypeRow>;

    constructor(headers: Headers, layouts: Layouts, type: TypeId, owing: boolean) {
        this.seen = new PairIndex();
        this.types = new IdList<TypeRow>();
        this.add(type);
        for (let next: uint32 = 0; next < this.types.count(); next += 1) {
            const found = inside(headers, layouts, this.types.at(next), false);
            for (let position: uint32 = 0; position < found.count(); position += 1) {
                if (!owing || layouts.owes(headers, found.at(position))) this.add(found.at(position));
            }
        }
    }

    count(): uint32 { return this.types.count(); }
    at(position: uint32): TypeId { return this.types.at(position); }

    private add(this: mut<Contents>, type: TypeId): void {
        if (this.seen.insert(type.position, 0, 0) === null) this.types.append(type);
    }
}
