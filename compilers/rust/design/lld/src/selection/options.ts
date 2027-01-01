/** [lld]
 * Owns: What the caller selects.
 * Excludes: Rediscovering selection, reachability or effects.
 */

import { design } from "../../design.js";
import type { FieldName } from "../layout/class.js";
import { type List } from "@platform/list";
import { Bounds } from "./arguments.js";
import { Markers } from "../layout/attributes.js";
import { Links } from "./links.js";
import { type Choice } from "@program/targets/publication/select";
import type { mut, uint32 } from "@platform/core";

export class RustOptions {
    entries: List<Choice>;
    bounds: Bounds;
    fields: List<FieldName>;
    classes: Links;
    links: Links;
    markers: Markers;
    test: boolean;
    modulePrefix: string;
    styleNames: boolean;

    constructor() {
        design();
    }

    named(this: mut<RustOptions>, root: uint32, name: string): void {
        design();
    }

    select(this: mut<RustOptions>, entry: uint32): void {
        design();
    }
}
