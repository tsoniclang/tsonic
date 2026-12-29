/** [lld]
 * Data and work: Line breaks, offsets in bytes of UTF-8 and in units of the platform, and line starts. Restore the
 *   positions and lines from a mark
 * Excludes: token classification
 */

import { design } from "../design.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { type SourceText } from "../platform/text.js";
import type { Units } from "../base/text/units.js";
import { Lines, type LineLookup } from "./position.js";

export class CursorMark implements ImplicitlyCopyable {
    readonly units: uint32;
    readonly bytes: uint32;
    readonly lines: uint32;

    constructor(units: uint32, bytes: uint32, lines: uint32) {
        design();
    }
}

export function isLineBreak(scalar: uint32): boolean {
    design();
}

export class SourceCursor {
    constructor(source: SourceText) {
        design();
    }

    position(): uint32 {
        design();
    }

    mark(): CursorMark {
        design();
    }

    restore(this: mut<SourceCursor>, mark: CursorMark): void {
        design();
    }

    read(this: mut<SourceCursor>): uint32 | null {
        design();
    }

    lineAt(offset: uint32): LineLookup {
        design();
    }

    outsideLines(units: Units): Lines {
        design();
    }
}
