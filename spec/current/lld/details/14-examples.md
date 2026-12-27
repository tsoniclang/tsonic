# [14. What a target tells the checker](../14-descriptions.md)

## 8. Examples

The facts are shortened to what is special.

**.NET.** The program uses `Write` and `Flush`:

    export declare class Stream implements ImplicitlyCopyable { private constructor(); }
    export declare class StreamWriter implements ImplicitlyCopyable {
        constructor(stream: Stream);
        constructor(path: string);
        Write(value: string): void;
        Write(value: int32): void;
        Write(value: Unknown): void;   // object
        Flush(): void;
    }
    facts     Stream, StreamWriter: category handle

**Rust.** `fn first(&self) -> Option<&u8>`, `fn slot(&mut self, i: usize) -> &mut u8`, and `fn save<'a>(to: &mut Option<&'a i32>, from: &'a i32)`:

    export declare class Buffer {
        constructor();
        first(): uint8 | null;
        slot(this: mut<Buffer>, i: uint64): mut<uint8>;
    }
    facts     Buffer: category owner, release platform; sendable, shareable
              slot: escapes result
    omitted   save: a loan goes to another input

**Mojo.** `def each[T: Copyable, //, N: Int](items: List[T], mut count: Int64, var last: T)`:

    export declare function each<T extends Copyable, N extends comptime<int64>>(items: T[], count: mut<int64>, last: owned<T>): void;
    facts     fails no; count writes replace on success, none on failure; items and count escape no

**JavaScript.** `statSync` of `"fs"`:

    export declare function statSync(path: string): Stats;
    export declare class Stats implements ImplicitlyCopyable {
        private constructor();
        size(): float64;
    }
    facts     category handle
