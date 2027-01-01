/** [lld]
 * Owns: Public type aliases for selected entry signatures.
 * Publish each class declaration name once even if several retained applications are public. Preserve distinct public aliases.
 * Collect selected aliases by their shared storage declaration. Keep the first public application in source order.
 * Several public applications share one declaration in the source module. Qualify the shared short name once.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../design.js";
import { type mut } from "@platform/core";
import { type List } from "@platform/list";
import type { Module } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { TypeNames } from "@program/types/public-names";
import type { Layout } from "../layout/layout.js";
import type { OutputStructs } from "../selection/structs.js";
import type { Tree } from "../tree/tree.js";
import { RustPublicType } from "./manifest.js";

export class Spellings {
    constructor(styleNames: boolean, types: boolean) {
        design();
    }
    /** [lld] Reserve exposed source words before selecting keyword spellings, then qualify repeated exports by their original module identities. The package and each path component use moduleWord. */
    add(this: mut<Spellings>, name: string, home: Module | null): void {
        design();
    }
    /** [lld] Qualify a class shared by several public applications, preserving its unique module path. */
    shared(this: mut<Spellings>, name: string): void {
        design();
    }
    get(name: string, home: Module | null): string {
        design();
    }
    helper(name: string, home: Module | null, suffix: string): string {
        design();
    }
}

export function exposeTypes(
    root: mut<Tree>,
    program: Program,
    structs: OutputStructs,
    layout: Layout,
    names: TypeNames,
): List<RustPublicType> {
    design();
}
