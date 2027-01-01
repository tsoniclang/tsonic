/** [lld]
 * Data and work: Escape decoding and first invalid range
 * Excludes: accepting an invalid name
 */

import { design } from "../../design.js";
import { type SourceCursor } from "../../source/cursor.js";
import { type owned, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { SourceText } from "../../platform/text.js";

export function escapedName(source: SourceText, cursor: mut<SourceCursor>, start: uint32): string | null {
    design();
}

export class UnknownEscape implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly end: uint32;

    constructor(start: uint32, end: uint32) {
        design();
    }
}

export class QuotedText {
    readonly value: string | null;
    readonly open: boolean;

    constructor(value: owned<string | null>, open: boolean) {
        design();
    }
}

export function passedText(source: SourceText, cursor: mut<SourceCursor>): boolean {
    design();
}

export function quotedText(
    source: SourceText,
    cursor: mut<SourceCursor>,
    quote: uint32,
): QuotedText | UnknownEscape | null {
    design();
}
