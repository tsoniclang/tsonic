/** [lld] Refine common host definitions by native representation, ownership, parameter constraints and links. A difference may separate candidates, never join them. Keep the final representative and multiplicity for each definition. A singleton has no Mojo type parameters. */
import { design } from "../../design.js";
import type { InstanceId } from "@core/storage/key";
import type { origins } from "@platform/core";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { Program } from "@program/rows/program";
import type { Definitions, Representatives } from "@program/targets/definitions";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "./layout.js";

export class Families {
    readonly source: origins<Definitions, program | layout>;
    readonly groups: Representatives;
    constructor(program: Program, layout: Layout, defined: Uint32Vector, visible: Uint32Vector) {
        design();
    }
    routine(id: InstanceId): boolean {
        design();
    }
    applied(type: TypeId): boolean {
        design();
    }
}
