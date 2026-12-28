import { attr, native } from "lang:attributes";
// The reader on Node. The Mojo host uses the same protocol through reader.mojo.ts.
import type { ImplicitlyCopyable } from "lang:capabilities";
import type { InputBytes } from "@platform/input";

attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }), { content: native({ keeps: true }) });
export declare function input(content: owned<uint8[]>): InputBytes;
// The program and its version.
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function program(): string;
// The folder with the files that an output can need.
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function runtime(): string;

// Resolve the physical source of a source map relative to its output folder.
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function pathTo(folder: string, path: string): string;

attr(native({ category: "handle", identity: true }), {
    constructor: native({ fails: true, reenters: false, thread: "program", requires: "nothing" }),
    use: native({ fails: true, reenters: false, thread: "program", requires: "nothing" }),
    name: native({ fails: true, reenters: false, thread: "program", requires: "nothing" }),
    member: native({ fails: true, reenters: false, thread: "program", requires: "nothing" }),
    read: native({ fails: true, reenters: false, thread: "program", requires: "nothing" }),
    site: native({ fails: true, reenters: false, thread: "program", requires: "nothing" }),
    link: native({ fails: true, reenters: false, thread: "program", requires: "nothing" }),
    next: native({ fails: true, reenters: false, thread: "program", requires: "nothing" }),
    word: native({ fails: true, reenters: false, thread: "program", requires: "nothing" }),
    text: native({ fails: true, reenters: false, thread: "program", requires: "nothing" }),
    maybe: native({ fails: true, reenters: false, thread: "program", requires: "nothing" }),
    number: native({ fails: true, reenters: false, thread: "program", requires: "nothing" }),
    truth: native({ fails: true, reenters: false, thread: "program", requires: "nothing" }),
    form: native({ fails: true, reenters: false, thread: "program", requires: "nothing" })
});
export declare class Reader implements ImplicitlyCopyable {
    constructor();
    use(instance: string, folder: string, name: string, source: string | null): void;
    // A name that the last use needs.
    name(name: string): void;
    member(name: string): void;
    // Reads the types. The steps of the answer follow.
    read(folder: string): void;
    site(id: string, instance: string, module: string, name: string): void;
    // The steps with the links of these functions follow. `folder` is that of the output.
    link(folder: string): void;

    next(): boolean;
    word(): string;
    text(position: uint32): string;
    // `null` for a value that is not there.
    maybe(position: uint32): string | null;
    number(position: uint32): float64;
    truth(position: uint32): boolean;
    // `text`, `number` or `truth`.
    form(position: uint32): string;
}
