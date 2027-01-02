import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { is, move, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Groups } from "@program/targets/needs/groups";
import type { WrittenDefinitions } from "@program/targets/needs/supply";
import type { Selection } from "@program/targets/publication/select";
import { Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { absence, tagged } from "./union.js";

// A free arm can coincide with another one after substitution. Optional
// storage is outside the join and is unaffected by a repeated payload.
export function openJoin(program: Program, type: TypeId): boolean {
    if (!program.types.open(type) || !tagged(program, type)) {
        return false;
    }
    let variable = false;
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const arm = program.types.member(type, i);
        if (absence(program, arm) || !program.types.open(arm)) {
            continue;
        }
        if (!is<Variable>(program.types.at(arm).shape)) {
            return false;
        }
        variable = true;
    }
    return variable;
}

export class Joins {
    readonly owners: IdList<InstanceKey>;
    readonly patterns: IdList<TypeRow>;
    private readonly positions: PairIndex;
    constructor(program: Program, selected: Selection, written: WrittenDefinitions, groups: Groups) {
        let owners = new IdList<InstanceKey>();
        let patterns = new IdList<TypeRow>();
        let seen = new PairIndex();
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            const id = new Id<InstanceKey>(i);
            if (!selected.facts.index.body(i) || !groups.instance(id).same(id)) {
                continue;
            }
            const body = written.body(id);
            const count = rowCount(body.bindings);
            for (let j: uint32 = 0; j <= count; j += 1) {
                const type = j === count ? body.signature.result.type : rowAt(body.bindings, j).type;
                if (!openJoin(program, type)) {
                    continue;
                }
                const key = program.types.withoutAbsence(type);
                if (seen.insert(i, key.position, owners.count()) === null) {
                    owners.append(id);
                    patterns.append(type);
                }
            }
        }
        this.positions = move(seen);
        this.owners = move(owners);
        this.patterns = move(patterns);
    }

    lookup(program: Program, owner: InstanceId, pattern: TypeId): uint32 | null {
        return this.positions.lookup(owner.position, program.types.withoutAbsence(pattern).position);
    }
}
