/** [lld]
 * Own the common decimal suffix for names whose native spellings would otherwise meet.
 * Data and work: Digit and radix recognition, decimal syntax and the decimal text of a number
 * Excludes: choosing a numeric type
 */

import { design } from "../../design.js";
import type { SourceText } from "../../platform/text.js";
import type { mut, uint32 } from "../../platform/core.js";
import { type TextPieces } from "../../platform/unicode.js";

export function digit(scalar: uint32 | null): uint32 | null {
    design();
}

export function base(prefix: uint32 | null): uint32 {
    design();
}

export function appendNumber(output: mut<TextPieces>, value: uint32): void {
    design();
}

/** [lld] Append an underscore and the decimal ordinal, only for an actual collision. */
export function numberedName(stem: string, number: uint32): string {
    design();
}

export function numberEnd(source: SourceText, begin: uint32, real: boolean): uint32 | null {
    design();
}
