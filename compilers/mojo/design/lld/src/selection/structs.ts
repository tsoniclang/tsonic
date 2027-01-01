/** [lld] For an applied nominal family use the class declaration and its module for both allocation passes. A local alias can name a closed application only. Leave an exported concrete ABI and its module to shared public names. */
import type { Families } from "../layout/definitions.js";
/** [lld] Give each shared class one row and one field-name plan. Resolve nonrepresentative types through this same row. */
import type { Spelling } from "./spelling.js";
/** [lld] Retain declared type names as the prefix and combine generated type components in upper camel case before checking collisions. */
/** [lld] Read the declaring home and type stem from shared names. Reserve authored names in that module. Declare each structural alias at its chosen home and reexport secondary spellings. Use the common module for a type with no source home. A read companion and all uses refer to the same selected definition. */
import type { PairIndex } from "@base/identity/pair-index";
import type { TypeNames } from "@program/types/public-names";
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

/** [lld] Preserve the source prefix of the shared closed type name and capitalize generated components. */
function closedName(codes: TypeNames, type: TypeId): string {
    design();
}

/** [lld] Use the shared payload stem for every tagged union before reserving its Mojo spelling in the local scope. */
function preferredName(program: Program, codes: TypeNames, families: Families, type: TypeId): string {
    design();
}

/** [lld] Reserve source-ready field names before transformed names in each closed struct. Store the selected member name under the original type and field key. Native fields remain fixed. */
export class OutputStructs {
    field(type: TypeId, name: string): string {
        design();
    }
    readonly spelling: Spelling;
    private armPositions: PairIndex;
    private armWords: List<string>;
    readonly pending: PendingGroups;
    private readonly used: borrow<Uint32Vector, order>;

    constructor(program: Program, order: OutputOrder, layout: Layout, names: mut<TakenNames>, families: Families) {
        design();
    }

    /** [lld] Allocate a closed name for each arm within this union. Share the allocation across read, move and release. Reserve wrappers for scalar arms that have the same native type. */
    private armNames(this: mut<OutputStructs>, program: Program, codes: TypeNames, names: mut<TakenNames>): void {
        design();
    }

    /** [lld] The allocated arm stem, keyed by both union and arm. */
    arm(union: TypeId, type: TypeId): string {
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
