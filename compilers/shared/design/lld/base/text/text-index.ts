/** [lld]
 * Data and work: Spelling interning and reverse lookup
 * Excludes: case or Unicode normalization
 */

import { design } from "../../design.js";
import type { mut, uint32 } from "../../platform/core.js";

export class TextIndex {
    constructor(limit: uint32) {
        design();
    }

    count(): uint32 {
        design();
    }

    lookup(key: string): uint32 | null {
        design();
    }

    key(index: uint32): string {
        design();
    }

    intern(this: mut<TextIndex>, key: string): uint32 | null {
        design();
    }
}
