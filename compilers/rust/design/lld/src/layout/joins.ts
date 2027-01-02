/** [lld] Index a union with at least two possible payloads and a free arm at
 * the generic declaration that stores it. Collapse can follow from equality
 * between any two arguments. Identify the join by the whole pattern without
 * absence. Its optional shell is independent of the payload.
 */
import { design } from "../../design.js";
import type { IdList } from "@base/identity/list";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Groups } from "@program/targets/needs/groups";
import type { WrittenDefinitions } from "@program/targets/needs/supply";
import type { Selection } from "@program/targets/publication/select";
import type { TypeId, TypeRow } from "@types/rows/type-rows";

export function openJoin(program: Program, type: TypeId): boolean {
    design();
}

export class Joins {
    readonly owners: IdList<InstanceKey>;
    readonly patterns: IdList<TypeRow>;
    constructor(program: Program, selected: Selection, written: WrittenDefinitions, groups: Groups) {
        design();
    }
    lookup(program: Program, owner: InstanceId, pattern: TypeId): uint32 | null {
        design();
    }
}
