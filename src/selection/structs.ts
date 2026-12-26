import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { InstanceKey } from "@core/storage/key";
import type { Slot } from "@core/storage/slot";
import { type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Reach } from "@program/targets/reach";
import { onlyArm, tagged } from "../layout/union.js";
import { kindShared, kindWeak, kindMutex, kindGuard, kindMap, kindArray, kindList, kindSlice } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";

// Collect types only for emitted routines. A queue permits mutually recursive layouts.
export class OutputStructs {
    types: IdList<TypeRow>;
    private known: Uint32Vector;

    constructor(program: Program, reach: Reach) {
        this.types = new IdList<TypeRow>();
        this.known = zeros(program.types.count());
        for (let i: uint32 = 0; i < reach.instances.count(); i += 1) {
            if (reach.instances.at(i) === 0) continue;
            const routine = program.rows.instances.at(new Id<InstanceKey>(i));
            this.add(program, routine.signature.result);
            for (let j: uint32 = 0; j < routine.code.body.rows.slots.count(); j += 1) {
                this.add(program, routine.code.body.rows.slots.at(new Id<Slot>(j)).type);
            }
        }
        for (let i: uint32 = 0; i < this.types.count(); i += 1) {
            const type = this.types.at(i);
            if (program.types.kind(type).same(kindMap)) {
                this.add(program, program.types.argument(type, 1));
                continue;
            }
            if (tagged(program, type)) {
                for (let m: uint32 = 0; m < program.types.memberCount(type); m += 1) {
                    this.add(program, program.types.member(type, m));
                }
                continue;
            }
            const fields = program.rows.fieldsOf(type);
            if (fields === null) continue;
            for (let j: uint32 = 0; j < fields.count; j += 1) {
                this.add(program, program.rows.fields.at(program.rows.pool.at(fields, j)).type);
            }
        }
    }

    private add(this: mut<OutputStructs>, program: Program, type: TypeId): void {
        let id = type;
        for (;;) {
            const arm = onlyArm(program, id);
            if (arm !== null) id = arm;
            else if (program.types.kind(id).same(kindShared) || program.types.kind(id).same(kindWeak)
                || program.types.kind(id).same(kindGuard) || program.types.kind(id).same(kindMutex)) id = program.types.argument(id, 0);
            else if (program.types.kind(id).same(kindList) || program.types.kind(id).same(kindArray) || program.types.kind(id).same(kindSlice)) id = program.types.argument(id, 0);
            else break;
        }
        if (this.known.at(id.position) !== 0) return;
        this.known.replace(id.position, 1);
        if (program.types.kind(id).same(kindMap) || tagged(program, id) || program.rows.fieldsOf(id) !== null) this.types.append(id);
    }
}
