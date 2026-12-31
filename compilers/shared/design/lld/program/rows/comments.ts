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

export class Comments {
    constructor() {
        design();
    }

    /** [lld] Append once per authored comment. The declaration and its name share a group. */
    add(this: mut<Comments>, key: ModuleKey, site: Site, name: Site | null, comment: owned<SourceComment>): void {
        design();
    }

    /** [lld] Resolve the package instance, module and both UTF-16 endpoints.
     * Keep only populated groups. Never retain syntax or source input here.
     */
    at(instance: string, source: string, start: uint32, end: uint32): borrow<List<SourceComment>, this> {
        design();
    }
}
