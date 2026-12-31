/** [lld]
 * Owns: Ordered comment text at published source sites
 * Excludes: Syntax traversal and native rendering
 */

import { design } from "../../design.js";
import type { borrow, mut, owned, uint32 } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { ModuleKey } from "../../source/project.js";
import type { Site } from "./boundary.js";

export class SourceComment {
    readonly doc: boolean;
    readonly trailing: boolean;
    readonly lines: List<string>;

    constructor(doc: boolean, trailing: boolean, lines: owned<List<string>>) {
        design();
    }
}

export class CommentGroup {
    readonly blankBefore: boolean;
    items: List<SourceComment>;

    constructor(blankBefore: boolean) {
        design();
    }
}

export class Comments {
    constructor() {
        design();
    }

    /** [lld] Index the first leading comment or gap at its statement. The first
     * attachment fixes the gap. A null item records only a gap. Append real
     * comments in order. Share the site with its name. */
    add(
        this: mut<Comments>,
        key: ModuleKey,
        site: Site,
        name: Site | null,
        blankBefore: boolean,
        comment: owned<SourceComment | null>,
    ): void {
        design();
    }

    /** [lld] Resolve the package instance, module and both UTF-16 endpoints.
     * Keep only populated groups. Never retain syntax or source input here.
     */
    at(instance: string, source: string, start: uint32, end: uint32): borrow<CommentGroup, this> {
        design();
    }
}
