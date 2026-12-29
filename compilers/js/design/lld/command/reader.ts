import { attr, native } from "lang:attributes";
import type { Copy } from "lang:capabilities";
import type { InputBytes } from "@platform/input";

attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }), {
    content: native({ keeps: true }),
});
export declare function input(content: owned<uint8[]>): InputBytes;
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function program(): string;
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function runtime(): string;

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
    form: native({ fails: true, reenters: false, thread: "program", requires: "nothing" }),
});
export declare class Reader implements Copy {
    constructor();
    use(instance: string, folder: string, name: string, source: string | null): void;
    name(name: string): void;
    member(name: string): void;
    read(folder: string): void;
    site(id: string, instance: string, module: string, name: string): void;
    link(folder: string): void;

    next(): boolean;
    word(): string;
    text(position: uint32): string;
    maybe(position: uint32): string | null;
    number(position: uint32): float64;
    truth(position: uint32): boolean;
    form(position: uint32): string;
}
