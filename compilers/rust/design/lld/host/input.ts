/** [lld]
 * Owns: Rust host support for input.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";

export type ByteWidth = uint64;

export class InputBytes {
    readonly content: uint8[];

    constructor(content: owned<uint8[]>) {
        design();
    }
}

export function holdBytes(bytes: InputBytes): borrow<InputBytes | null> {
    design();
}

export function requestWidth(count: uint32): ByteWidth {
    design();
}

export function narrowWidth(width: ByteWidth): uint32 | null {
    design();
}

export function byteWidth(bytes: InputBytes): ByteWidth {
    design();
}
