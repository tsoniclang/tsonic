/** [lld]
 * Data and work: Punctuation and contextual angle splitting
 * Excludes: expression precedence
 */

import { design } from "../../design.js";
import { type Terminal } from "./terminals.js";
import type { SourceCursor } from "../../source/cursor.js";
import type { mut, uint32 } from "../../platform/core.js";
import type { SourceText } from "../../platform/text.js";

export function lessOperator(source: SourceText, cursor: mut<SourceCursor>): Terminal {
    design();
}

export function greaterOperator(source: SourceText, cursor: mut<SourceCursor>): Terminal {
    design();
}

export function punctuation(source: SourceText, cursor: mut<SourceCursor>, scalar: uint32): Terminal {
    design();
}
