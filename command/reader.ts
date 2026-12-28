// The reader on Node. The Mojo host uses the same protocol through reader.mojo.ts.
import type { ImplicitlyCopyable } from "lang:capabilities";
import type { InputBytes } from "@platform/input";

export declare function input(content: owned<uint8[]>): InputBytes;
// The program and its version.
export declare function program(): string;
// The folder with the files that an output can need.
export declare function runtime(): string;

// Resolve the physical source of a source map relative to its output folder.
export declare function pathTo(folder: string, path: string): string;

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
