import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { DeliveryId, DeliveryKey, InstanceId } from "@core/storage/key";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { mut, uint32 } from "@platform/core";
import { concat, decimal } from "../../platform/format.js";

// The names in every interface value: the object or the base of its address and the function that releases it. The
// value of an interface whose values can own each other has a step instead, and so has a closure of such a type beside its release.
export const valueName = "value";
export const releaseName = "release";
export const stepName = "step";

// How the functions of an interface are called. The first class that is seen through it gives the names for all.
export class Views {
    // By interface type: one more than its first delivery, or zero.
    private first: Uint32Vector;
    private members: PairIndex;
    private names: List<string>;

    constructor(program: Program) {
        this.first = zeros(program.types.count());
        this.members = new PairIndex();
        this.names = createList<string>();
        for (let position: uint32 = 0; position < program.deliveries(); position += 1) {
            const seen = program.delivery(new Id<DeliveryKey>(position)).seen.position;
            if (this.first.at(seen) !== 0) continue;
            this.first.replace(seen, position + 1);
            this.table(program, new Id<DeliveryKey>(position));
        }
    }

    private table(this: mut<Views>, program: Program, id: DeliveryId): void {
        const row = program.delivery(id);
        const start = rowCount(this.names);
        for (let position: uint32 = 0; position < row.functions.count; position += 1) {
            const wanted = program.instance(program.at(row.functions, position)).name;
            let name = wanted;
            for (let number: uint32 = 1; this.taken(start, name); number += 1) name = concat(concat(wanted, "_"), decimal(number));
            this.members.insert(row.seen.position, position, rowCount(this.names));
            appendRow(this.names, name);
        }
    }

    private taken(start: uint32, name: string): boolean {
        if (name === releaseName || name === valueName || name === stepName) return true;
        for (let position = start; position < rowCount(this.names); position += 1) if (rowAt(this.names, position) === name) return true;
        return false;
    }

    // Null if no class is seen through the interface. Then it has no value, and a call of it never runs.
    name(seen: TypeId, position: uint32): string | null {
        const row = this.members.lookup(seen.position, position);
        return row === null ? null : rowAt(this.names, row);
    }

    // One of the functions at this position. All of them have the same inputs and result.
    function(program: Program, seen: TypeId, position: uint32): InstanceId | null {
        const first = this.first.at(seen.position);
        if (first === 0) return null;
        return program.at(program.delivery(new Id<DeliveryKey>(first - 1)).functions, position);
    }
}
