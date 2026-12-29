import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { type borrow, move, type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import {
    kindBlock,
    kindUnsafeCell,
    kindWord,
    kindArray,
    kindNominal,
    kindRecord,
    kindUnion,
    kindVoid,
    grows,
    produces,
} from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import { type Duty, dutyFinish, dutyRelease } from "../../verify/state/evidence.js";
import type { Layouts } from "./layouts.js";

// Include hidden and exposed arguments for transfer. A host call exposes only visible parts.
export function inside(headers: Headers, layouts: Layouts, type: TypeId, hidden: boolean): IdList<TypeRow> {
    return components(headers, layouts, type, hidden, false);
}

function components(
    headers: Headers,
    layouts: Layouts,
    type: TypeId,
    hidden: boolean,
    heldOnly: boolean,
): IdList<TypeRow> {
    const types: borrow<Types> = headers.types();
    const kind = types.kind(type);
    let found = new IdList<TypeRow>();
    if (kind.same(kindNominal) || kind.same(kindRecord)) {
        const count = layouts.fieldCount(headers, type);
        for (let position: uint32 = 0; position < count; position += 1) {
            const field = layouts.field(headers, type, position);
            if (field.content.owned()) {
                found.append(field.type);
            }
        }
        for (let slot: uint32 = 0; hidden && slot < types.argumentCount(type); slot += 1) {
            const storage = types.hiddenArgument(type, slot);
            if (storage === null || !storage.present() || (heldOnly && !storage.holds())) {
                continue;
            }
            const part = types.argument(type, slot);
            if (!types.kind(part).same(kindVoid)) {
                found.append(part);
            }
        }
    } else if (kind.same(kindUnion)) {
        const count = types.alternativeCount(type);
        for (let position: uint32 = 0; position < count; position += 1) {
            found.append(types.alternative(type, position));
        }
    } else if (kind.same(kindArray)) {
        if (!types.emptyExtent(types.extent(type))) {
            found.append(types.argument(type, 0));
        }
    } else if (grows(kind) || kind.same(kindBlock) || kind.same(kindUnsafeCell)) {
        for (let slot: uint32 = 0; slot < types.argumentCount(type); slot += 1) {
            found.append(types.argument(type, slot));
        }
    } else if (kind.same(kindWord) || produces(kind)) {
        found.append(types.argument(type, 0));
    }
    return move(found);
}

// A storage check traverses every part. An obligation follows only edges carrying that duty.
export class Contents {
    private seen: PairIndex;
    private types: IdList<TypeRow>;

    // Follow all storage with null, finish obligations with dutyFinish, and cleanup with dutyRelease.
    // A raw block leaves its element ends to explicit operations. Its own cleanup sees no elements.
    constructor(headers: Headers, layouts: Layouts, type: TypeId, only: Duty | null) {
        this.seen = new PairIndex();
        this.types = new IdList<TypeRow>();
        this.add(type);
        for (let next: uint32 = 0; next < this.types.count(); next += 1) {
            const holder = this.types.at(next);
            if (only !== null && only.same(dutyRelease) && headers.types().kind(holder).same(kindBlock)) {
                continue;
            }
            const found = components(headers, layouts, holder, true, true);
            for (let position: uint32 = 0; position < found.count(); position += 1) {
                const part = found.at(position);
                if (
                    only === null ||
                    (only.same(dutyFinish) && layouts.owes(headers, part)) ||
                    (only.same(dutyRelease) && layouts.releasesValue(part))
                ) {
                    this.add(part);
                }
            }
        }
    }

    count(): uint32 {
        return this.types.count();
    }
    at(position: uint32): TypeId {
        return this.types.at(position);
    }

    private add(this: mut<Contents>, type: TypeId): void {
        if (this.seen.insert(type.position, 0, 0) === null) {
            this.types.append(type);
        }
    }
}
