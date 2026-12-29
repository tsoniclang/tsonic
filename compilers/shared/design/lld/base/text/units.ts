/** [lld]
 * Data and work: Convert source offsets from platform units to UTF-16 with one `Units(text)` per text per pass.
 *   `Extent` holds both ends of a span
 * Excludes: widths of a character, lines
 */

import { design } from "../../design.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";

export class Extent implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly end: uint32;

    constructor(start: uint32, end: uint32) {
        design();
    }
}

export class Units {
    constructor(text: string) {
        design();
    }

    outside(offset: uint32): uint32 {
        design();
    }

    extent(start: uint32, end: uint32): Extent {
        design();
    }
}
