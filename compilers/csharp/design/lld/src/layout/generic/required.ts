import { design } from "../../design.js";
import { Id } from "@base/identity/id";
import type { InstanceKey, RequirementKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { type SelectedBody } from "@program/targets/control/bodies";
import type { Definitions } from "@program/targets/definitions";
import { type Subject } from "@program/targets/parameters/subject";
import type { Selection } from "@program/targets/publication/select";
import { type TypeId } from "@types/rows/type-rows";
import { AppliedPolicies } from "./applied.js";
import { OpenCall } from "./contracts.js";

export class Caller {
    readonly id: Id<InstanceKey>;
    readonly subject: Subject;
    readonly body: borrow<SelectedBody, body>;

    constructor(id: Id<InstanceKey>, subject: Subject, body: SelectedBody) {
        design();
    }
}

export class Required {
    samples: Id<InstanceKey>[];

    constructor(program: Program, selected: Selection, source: Definitions) {
        design();
    }

    member(program: Program, key: RequirementKey): uint32 | null {
        design();
    }

    applied(program: Program, selected: Selection, source: Definitions): AppliedPolicies {
        design();
    }

    open(member: uint32): borrow<OpenCall | null, this> {
        design();
    }

    answer(type: TypeId, member: uint32): uint32 | null {
        design();
    }
}
