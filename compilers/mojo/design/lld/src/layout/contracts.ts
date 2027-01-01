/** [lld] Match each retained requirement by its declaration in Definitions.contract and the receiver in Definitions.formals. Check the actual selected call, available receiver, parameter and result representation, executor and failure route before sharing. Closed signatures use their selected passing modes. A method available only through dispatch or a different spelling keeps a separate caller. */
/** [lld] Project requirements by final caller, formal and contract. Reuse a projection with the same member identities and effects. Add conformance once per actual receiver. A fixed receiver needs no new bound. */
import { design } from "../../design.js";
import type { PairIndex } from "@base/identity/pair-index";
import type { IdList } from "@base/identity/list";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { List } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Definitions, Representatives } from "@program/targets/definitions";
import type { Layout } from "./layout.js";

import type { InstanceId, InstanceKey, RequirementKey } from "@core/storage/key";
import type { TypeId } from "@types/rows/type-rows";
import type { uint32 } from "@platform/core";
export function available(
    program: Program,
    layout: Layout,
    source: Definitions,
    id: InstanceId,
    witnesses: Uint32Vector,
): boolean {
    design();
}

export class Projection {
    readonly contract: TypeId;
    readonly owner: TypeId;
    keys: List<RequirementKey>;
    methods: IdList<InstanceKey>;
    bounds: PairIndex;
    constructor(key: RequirementKey) {
        design();
    }
    same(other: Projection): boolean {
        design();
    }
}

export class Contracts {
    traits: List<Projection>;
    constructor(program: Program, layout: Layout, source: Definitions, groups: Representatives, positions: PairIndex) {
        design();
    }

    required(routine: InstanceId, position: uint32, trait: uint32): boolean {
        design();
    }
    implementsTrait(type: TypeId, trait: uint32): boolean {
        design();
    }
}
