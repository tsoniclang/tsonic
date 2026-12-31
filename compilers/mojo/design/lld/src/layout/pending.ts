import { design } from "../../design.js";
import { IdList } from "@base/identity/list";
import { type Uint32Vector } from "@base/identity/uint32-vector";
import type { Program } from "@program/rows/program";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Layout } from "./layout.js";

export class PendingGroups {
    constructor(program: Program, layout: Layout, used: Uint32Vector) {
        design();
    }

    has(type: TypeId): boolean {
        design();
    }

    members(type: TypeId): IdList<TypeRow> {
        design();
    }
}
