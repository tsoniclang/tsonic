/** [lld]
 * Owns: Requested entry choices and supplied native links.
 * Excludes: Selecting bodies or assigning body stamps.
 */

import { design } from "../../design.js";
import { type List } from "@platform/list";
import { type Choice } from "@program/targets/publication/select";
import type { mut, uint32 } from "@platform/core";
import { SuppliedLinks } from "../selection/links.js";

export class MojoOptions {
    entries: List<Choice>;
    links: SuppliedLinks;
    test: boolean;
    styleNames: boolean;

    constructor() {
        design();
    }

    select(this: mut<MojoOptions>, entry: uint32): void {
        design();
    }

    named(this: mut<MojoOptions>, root: uint32, name: string): void {
        design();
    }
}
