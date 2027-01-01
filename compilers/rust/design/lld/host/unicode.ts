/** [lld]
 * Owns: Rust host support for unicode.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";

export class TextPieces {
    text: string;

    constructor() {
        design();
    }
}

export function createText(): TextPieces {
    design();
}

export function appendText(output: mut<TextPieces>, part: string): void {
    design();
}

export function appendScalar(output: mut<TextPieces>, scalar: uint32): void {
    design();
}

export function finishText(output: TextPieces): string {
    design();
}
