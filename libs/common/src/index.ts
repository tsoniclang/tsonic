import { Copy } from "lang:capabilities";
import { comptime } from "lang:comptime";
import { unsafe } from "lang:unsafe";

export class Index<N extends comptime<uint32>> implements Copy {
    private readonly at: uint32;

    private constructor(at: uint32) {
        this.at = at;
    }

    static from<M extends comptime<uint32>>(at: uint32): Index<M> {
        if (at >= M) {
            throw new Error("The index is out of range");
        }
        return new Index<M>(at);
    }

    // Construction proved this.at < N. Neither projection changes N.
    of<T>(items: T[N]): borrow<T, items> {
        return unsafe(() => items[this.at]);
    }

    ofMut<T>(items: mut<T[N]>): mut<T, items> {
        return unsafe(() => items[this.at]);
    }
}
