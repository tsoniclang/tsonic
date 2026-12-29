import type { NumericBits } from "../../platform/bits.js";
import type { mut, uint32 } from "../../platform/core.js";
import { PairIndex } from "./pair-index.js";

function intern(index: mut<PairIndex>, first: uint32, second: uint32): uint32 {
    const next = index.count();
    return index.insert(first, second, next) ?? next;
}

// The pair of half identities uniquely identifies a scalar pattern.
// The caller supplies the domain through the containing table.
export class BitIndex {
    private upper: PairIndex;
    private lower: PairIndex;
    private patterns: PairIndex;

    constructor() {
        this.upper = new PairIndex();
        this.lower = new PairIndex();
        this.patterns = new PairIndex();
    }

    count(): uint32 {
        return this.patterns.count();
    }

    lookup(bits: NumericBits): uint32 | null {
        const first = this.upper.lookup(bits.word0, bits.word1);
        const second = this.lower.lookup(bits.word2, bits.word3);
        return first === null || second === null ? null : this.patterns.lookup(first, second);
    }

    intern(this: mut<BitIndex>, bits: NumericBits): uint32 {
        const first = intern(this.upper, bits.word0, bits.word1);
        const second = intern(this.lower, bits.word2, bits.word3);
        return intern(this.patterns, first, second);
    }
}
