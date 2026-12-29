import { IdList } from "../../base/identity/list.js";
import { move, type uint32 } from "../../platform/core.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import { type Duty, dutyFinish, dutyNothing, dutyPlain, dutyRelease, type Evidence } from "./evidence.js";

// The types of what can be there if the value is released. A value that somebody has to finish has no release, so of a union with
// such an arm the other arms are left.
export function remainder(evidence: Evidence, type: TypeId): IdList<TypeRow> {
    let result = new IdList<TypeRow>();
    const count: uint32 = evidence.duty(type).same(dutyFinish) ? evidence.armCount(type) : 0;
    if (count === 0) {
        result.append(type);
    }
    for (let next: uint32 = 0; next < count; next += 1) {
        const arm = evidence.arm(type, next);
        if (!evidence.duty(arm).same(dutyFinish)) {
            result.append(arm);
        }
    }
    return move(result);
}

// What such a value needs. A type without another arm has none.
export function leniency(evidence: Evidence, type: TypeId): Duty {
    const duty = evidence.duty(type);
    if (!duty.same(dutyFinish)) {
        return duty;
    }
    let most = dutyNothing;
    const count = evidence.armCount(type);
    for (let next: uint32 = 0; next < count; next += 1) {
        const arm = evidence.duty(evidence.arm(type, next));
        if (arm.same(dutyRelease) || (arm.same(dutyPlain) && most.same(dutyNothing))) {
            most = arm;
        }
    }
    return most;
}
