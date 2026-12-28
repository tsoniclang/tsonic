// The reader on Node. The Mojo host uses the same protocol through reader.mojo.ts.
import type { InputBytes } from "@platform/input";

export declare function input(content: owned<uint8[]>): InputBytes;
// The program and its version.
export declare function program(): string;
// The folder with the files that an output can need.
export declare function runtime(): string;
// Static names and every file used to resolve them. Point#sum denotes a static method.
export type Exported = { names: string[], files: string[] };
export declare function exported(path: string): Exported;
// How a module in a folder imports a file by its path.
export declare function pathTo(folder: string, path: string): string;
// How it imports native files of libraries: each one by the name of its package if Node finds it so, otherwise by its path.
export declare function named(folder: string, paths: string[]): string[];

export declare class Reader implements ImplicitlyCopyable {
    constructor();
    use(instance: string, folder: string, name: string, source: string | null): void;
    // A name that the last use needs.
    name(name: string): void;
    member(name: string): void;
    // Reads the types. The steps of the answer follow.
    read(folder: string): void;
    bind(id: string, root: string, folder: string, specifier: string, name: string, shape: string): void;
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
