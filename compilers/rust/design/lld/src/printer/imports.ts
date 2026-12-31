/** [lld]
 * Owns: Typed path positions and one import decision per spelling in a file.
 * Excludes: Resolving calls, reading completed output or renaming declarations.
 * Collect names from both streams before choosing spellings. Repetition of
 * one path is harmless. A visible binding prevents a short reference. If two
 * paths compete, prefer the runtime import to a crate item, leaving
 * the crate path qualified. Keep ambiguous peers qualified. Omit local imports.
 * Use a known module boundary for crate members. Group imports sharing a
 * parent path in first-use order. Wrap long groups and account for every
 * output line before locating declarations.
 */

import type { TextIndex } from "@base/text/text-index";
import { design } from "../../design.js";
import type { mut, uint32 } from "@platform/core";

export class Parts {
    constructor() {
        design();
    }

    text(this: mut<Parts>, part: string): void {
        design();
    }

    path(this: mut<Parts>, path: string): void {
        design();
    }

    /** [lld] Reserve a local spelling, including against unqualified references to this module. */
    shadow(this: mut<Parts>, name: string): void {
        design();
    }

    bind(this: mut<Parts>, name: string): void {
        design();
    }

    /** [lld] Reserve an insertion for a parameter whose use is known only after printing its body. */
    slot(this: mut<Parts>): uint32 {
        design();
    }

    fill(this: mut<Parts>, index: uint32, text: string): void {
        design();
    }

    /** [lld] A standalone fragment retains the original qualified paths. */
    full(): string {
        design();
    }

    /** [lld] Put use lines after the header. Render both streams with the same choices. */
    render(prefix: string, header: string, definitions: Parts | null, scopes: TextIndex): Rendered {
        design();
    }
}

export class Rendered {
    readonly text: string;
    readonly lines: uint32;

    constructor(text: string, lines: uint32) {
        design();
    }
}
