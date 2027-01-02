import type { ExternalForms } from "@program/targets/external-forms";
/** [lld]
 * Owns: Native class arguments, release plans and bounds at the use.
 * Offer the open native class operation after checking declared parameter positions, all conversions, and the absence of additional native bounds.
 * Excludes: Rediscovering selection, reachability or effects.
 */

import { design } from "../../design.js";
import { type mut, type owned, type uint32 } from "@platform/core";
import { type List } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Link, Links, Providers } from "./links.js";
import { Refusal } from "@program/targets/refusal";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import type { OutputStructs } from "./structs.js";

export class TypeBound {
    readonly id: string | uint32;
    readonly position: uint32;
    readonly trait: string;
    readonly path: List<uint32>;
    readonly actual: boolean;

    constructor(
        id: string | uint32,
        position: uint32,
        trait: owned<string>,
        path: owned<List<uint32>>,
        actual: boolean,
    ) {
        design();
    }
}

export class Bounds {
    cloneOn: List<TypeBound>;
    required: List<TypeBound>;

    constructor() {
        design();
    }

    trait(this: mut<Bounds>, id: string, name: string): void {
        design();
    }

    conforms(id: string, name: string): boolean {
        design();
    }
}

/** [lld] Use the checked role and bitwise layout for the runtime packed array.
 * A const extent is never a lane. Resolve other providers through their bounds. */
export function satisfies(program: Program, layout: Layout, type: TypeId, trait: string, bounds: Bounds): boolean {
    design();
}

export function checkArguments(
    program: Program,
    layout: Layout,
    providers: Providers,
    structs: OutputStructs,
    bounds: Bounds,
): Refusal | null {
    design();
}

/** [lld] Supply the uniform native applications to the shared definition planner. */
export function uniformLinks(
    program: Program,
    providers: Providers,
    links: Links,
    selected: List<Link | null>,
    bounds: Bounds,
): ExternalForms {
    design();
}
