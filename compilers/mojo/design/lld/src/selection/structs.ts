/** [lld] Retain declared type names as the prefix and combine generated type components in upper camel case before checking collisions. */
/** [lld] Read the declaring home and type stem from shared names. Reserve authored names in that module. Declare each structural alias at its chosen home and reexport secondary spellings. Use the common module for a type with no source home. A read companion and all uses refer to the same selected definition. */
import { design } from "../../design.js";
import { type Uint32Vector } from "@base/identity/uint32-vector";
import type { Origin } from "@core/storage/origin";
import { type borrow, type mut, type uint32 } from "@platform/core";
import { type List } from "@platform/list";
import type { Entry } from "@program/rows/boundary";
import { type TypeContents } from "@program/types/type-contents";
import type { Program } from "@program/rows/program";
import type { OutputOrder } from "./exports.js";
import type { ModuleId } from "@source/project";
import type { TypeId } from "@types/rows/type-rows";
import { PendingGroups } from "../layout/pending.js";
import type { Layout } from "../layout/layout.js";
import { TakenNames } from "./taken.js";

export const typesModule = "tsonic_types";

export class StructName {
    readonly type: TypeId;
    readonly module: ModuleId | null;
    readonly name: string;

    readonly origin: Origin | null;
    readonly extended: boolean;
    aliases: List<string>;
    incoming: string | null;
    readName: string | null;

    constructor(type: TypeId, module: ModuleId | null, name: string, origin: Origin | null, extended: boolean) {
        design();
    }
}

export function publicTypes(program: Program, contents: TypeContents, entries: List<Entry>): Uint32Vector {
    design();
}

export class OutputStructs {
    readonly pending: PendingGroups;
    private readonly used: borrow<Uint32Vector, order>;

    constructor(program: Program, order: OutputOrder, layout: Layout, names: mut<TakenNames>) {
        design();
    }

    uses(type: TypeId): boolean {
        design();
    }

    common(): boolean {
        design();
    }

    count(): uint32 {
        design();
    }
    row(position: uint32): borrow<StructName, this> {
        design();
    }

    at(type: TypeId): borrow<StructName, this> {
        design();
    }
}
