/** [lld]
 * Owns: Group whole list positions and propagate their storage needs
 * Excludes: Choosing a native representation
 */

import { design } from "../../../design.js";
import { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import { type ImplicitlyCopyable, type owned, type uint32 } from "../../../platform/core.js";
import type { Program } from "../../rows/program.js";
import type { Selection } from "./selection.js";

const lengthChange: uint32 = 4;
const capacity: uint32 = 8;
const removal: uint32 = 16;
const readProjection: uint32 = 32;
const changeProjection: uint32 = 64;

export class StorageNeeds implements ImplicitlyCopyable {
    readonly lengthChange: boolean;
    readonly capacity: boolean;
    readonly removal: boolean;
    readonly readProjection: boolean;
    readonly changeProjection: boolean;

    constructor(bits: uint32) {
        design();
    }
}

export class StorageUses {
    constructor(groups: owned<Uint32Vector>, marks: owned<Uint32Vector>) {
        design();
    }

    group(node: uint32): uint32 {
        design();
    }

    needs(group: uint32): StorageNeeds | null {
        design();
    }
}

export function storage(program: Program, selected: Selection): StorageUses {
    design();
}
