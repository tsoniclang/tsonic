import type { Selection } from "@program/targets/control/select";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { DeliveryKey } from "@core/storage/key";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindSlice } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { concat, decimal } from "../platform/format.js";

export const releaseName = "release";

// The function of a requirement in the table of an interface.
export function memberName(position: uint32): string {
    return concat("call_", decimal(position));
}

// The interface types.
export class Views {
    // By type: one if a slice is seen through this interface. Then the loans of the type have a count beside the object.
    private counted: Uint32Vector;

    constructor(program: Program, selection: Selection) {
        this.counted = zeros(program.types.count());
        for (let position: uint32 = 0; position < program.deliveries(); position += 1) {
            const id = new Id<DeliveryKey>(position);
            if (!selection.facts.index.delivery(id)) {
                continue;
            }
            const delivery = program.delivery(id);
            if (program.types.kind(delivery.concrete).same(kindSlice)) {
                this.counted.replace(delivery.seen.position, 1);
            }
        }
    }

    counts(type: TypeId): boolean {
        return this.counted.at(type.position) !== 0;
    }
}
