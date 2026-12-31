/** [lld]
 * Owns: The high and low halves of `NumericBits`
 * Excludes: Selecting an arithmetic policy
 */

import { design } from "../design.js";
import type { ImplicitlyCopyable, uint32 } from "./core.js";

export class NumericBits implements ImplicitlyCopyable {
    readonly word0: uint32;
    readonly word1: uint32;
    readonly word2: uint32;
    readonly word3: uint32;

    constructor(word0: uint32, word1: uint32, word2: uint32, word3: uint32) {
        this.word0 = word0;
        this.word1 = word1;
        this.word2 = word2;
        this.word3 = word3;
    }

    fits(width: uint32): boolean {
        design();
    }

    hash(): uint32 {
        design();
    }

    same(other: NumericBits): boolean {
        design();
    }
}
