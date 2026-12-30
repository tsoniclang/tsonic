import { hashPair } from "./words.js";
import type { ImplicitlyCopyable, uint32 } from "./core.js";

// Most significant word first. Narrow values have zeroes above their own width.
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
        if (width === 128) {
            return true;
        }
        if (this.word0 !== 0 || this.word1 !== 0) {
            return false;
        }
        if (width === 64) {
            return true;
        }
        if (this.word2 !== 0) {
            return false;
        }
        return width === 32 || (width < 32 && this.word3 >> width === 0);
    }

    hash(): uint32 {
        return hashPair(hashPair(this.word0, this.word1), hashPair(this.word2, this.word3));
    }

    same(other: NumericBits): boolean {
        return (
            this.word0 === other.word0 &&
            this.word1 === other.word1 &&
            this.word2 === other.word2 &&
            this.word3 === other.word3
        );
    }
}
