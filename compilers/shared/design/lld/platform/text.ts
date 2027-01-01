/** [lld]
 * Owns: Scalar widths, offsets and access to the units of a source
 * Excludes: Tokenization
 */

import { design } from "../design.js";
import type { borrow, owned, ImplicitlyCopyable, uint32 } from "./core.js";
import { scalarAt } from "./strings.js";

export function unitWidth(scalar: uint32): uint32 {
    design();
}

export function width16(scalar: uint32): uint32 {
    design();
}

export function usesUtf16(): boolean {
    design();
}

export function length16(text: string): uint32 {
    design();
}

export function width8(scalar: uint32): uint32 {
    design();
}

export function hasScalar(text: string, offset: uint32, expected: uint32): boolean {
    design();
}

export function byteLength(text: string): uint32 | null {
    design();
}

export class SourceText implements ImplicitlyCopyable {
    readonly byteLength: uint32;
    readonly length: uint32;

    constructor(text: owned<string>, byteLength: uint32) {
        design();
    }

    scalarAt(offset: uint32): uint32 | null {
        design();
    }

    hasScalar(offset: uint32, expected: uint32): boolean {
        design();
    }

    slice(start: uint32, end: uint32): string | null {
        design();
    }

    content(): borrow<string, this> {
        design();
    }

    matches(start: uint32, end: uint32, expected: string): boolean {
        design();
    }
}
