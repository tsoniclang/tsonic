import type { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { is, move, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Selection } from "@program/targets/selection/selection";
import type { Program } from "@program/rows/program";
import { SharedOwners } from "@program/targets/shared-owners";
import { type Kind, kindGuard, kindMutex } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";

// The native pointer in a guard names exactly the gate of its mutex. Either boundary can require that gate.
export class Gates {
    private outside: Uint32Vector;

    constructor(count: uint32) { this.outside = zeros(count); }

    record(this: mut<Gates>, kind: Kind, payload: TypeId, reached: boolean): void {
        if (reached && (kind.same(kindGuard) || kind.same(kindMutex))) this.outside.replace(payload.position, 1);
    }

    exposed(payload: TypeId): boolean { return this.outside.at(payload.position) !== 0; }
}

export class Threads {
    private readonly owners: SharedOwners;
    readonly gates: Gates;

    constructor(program: Program, selection: Selection) {
        this.owners = new SharedOwners(program, selection);
        let gates = new Gates(program.types.count());
        for (let i: uint32 = 0; i < rowCount(selection.demand); i += 1) {
            const type = rowAt(selection.demand, i).subject;
            if (!is<Id<TypeRow>>(type)) continue;
            const kind = program.types.kind(type);
            if (!kind.same(kindMutex) && !kind.same(kindGuard)) continue;
            gates.record(kind, program.types.argument(type, 0), this.owners.reached(type));
        }
        this.gates = move(gates);
    }

    atomic(payload: TypeId): boolean { return this.owners.cross(payload); }
    exposed(type: TypeId): boolean { return this.owners.reached(type); }
}
