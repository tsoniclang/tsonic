import { attr, native } from "lang:attributes";
// What only the platform can do for the command. `tool.mjs` has the code for Node, and `tool.mojo` that for the finished command.
// The program and its version.
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function program(): string;
// The folder in which the package `tsonic_runtime` stands, with the files that an output can need.
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function runtime(): string;
// The version of the Mojo that the environment of a folder has, for example `1.3.0`. An empty text if there is none.
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function version(folder: string): string;
// The folders in which `mojo build` looks for packages, in their order.
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function searched(folder: string): string[];
// What `mojo doc` prints for the package at `path`. `beside` is a folder with packages that it imports, or empty.
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function documentation(folder: string, path: string, beside: string): string;
// A text that is another one if a file at `path` or below it is another one.
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function contentOf(path: string): string;
