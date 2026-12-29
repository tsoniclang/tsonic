/** [lld]
 * Owns: `Wanted`, `WantedRow`
 * Excludes: collecting
 */

import { design } from "../design.js";
import { type uint32 } from "../platform/core.js";
import { type List } from "../platform/list.js";
import type { CollectingState } from "../platform/vocabulary.js";
import type { Wanted as Collected, WantedModule } from "../project/wanted.js";

export class WantedRow {
    readonly instance: string;
    readonly specifier: string;
    readonly path: string | null;
    readonly names: List<string>;
    readonly module: string;
    readonly start: uint32;
    readonly end: uint32;

    constructor(wanted: WantedModule) {
        design();
    }
}

export class Wanted {
    readonly state: CollectingState;
    readonly rows: List<WantedRow>;

    constructor(wanted: Collected) {
        design();
    }
}
