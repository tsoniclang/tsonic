/** [lld]
 * Owns: Resolve requested markers by identity.
 * Excludes: Inferring source obligations from uses or walking a body.
 */

import { design } from "../../design.js";
import { type owned, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import { Mark } from "../tree/attribute.js";

class Imported implements ImplicitlyCopyable {
    readonly path: string;
    readonly derive: boolean;
    constructor(path: owned<string>, derive: boolean) {
        design();
    }
}

export class Markers {
    constructor() {
        design();
    }

    add(this: mut<Markers>, id: string, path: string, derive: boolean): void {
        design();
    }

    find(id: string): Imported | null {
        design();
    }
}

export function resolved(program: Program, markers: Markers, index: uint32): Mark | Refusal {
    design();
}
