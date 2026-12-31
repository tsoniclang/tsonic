import { attr, native } from "lang:attributes";

// Command version and declared Cargo fields. A nonempty first element describes a read or parse failure.
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function version(): string;
/** Starts a new reader. Forgets all answers of the tools, so each reader asks every question once. */
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function begin(): void;
// The version response of a required inspection tool, empty if it cannot run.
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function toolVersion(folder: string, name: string): string;
/** The target that Cargo builds for: CARGO_BUILD_TARGET, else the system of the compiler. Fails if there is none. */
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function targetTriple(folder: string): string;
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function manifest(folder: string): string[];
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function roots(folder: string): string[];

// The first element of each list of texts is a failure, or empty.
/**
 * The question that a document answers, its place in the store in three parts, the identity of the package, the name, the
 * version and the folder of the crate, the folder for relative source names, the lock, then the versions of the crate that
 * the project uses.
 */
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }), {
    modules: native({ escapes: "no" }),
});
export declare function request(folder: string, alias: string, producer: string, modules: string[]): string[];
/** The inputs of a document: rows of a kind, a value and the folder for relative names. Starts a tool. */
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }), {
    modules: native({ escapes: "no" }),
});
export declare function inputs(folder: string, alias: string, producer: string, modules: string[]): string[];
/** The document as rows of a name, a text, a kind and the end in rows. Starts a tool. */
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }), {
    modules: native({ escapes: "no" }),
});
export declare function documentation(folder: string, alias: string, producer: string, modules: string[]): string[];
/**
 * The state of each path for the store: device, file number, size, modification time and change time. `absent` if there is
 * nothing, empty if the last change is less than two seconds old and thus proves no contents.
 */
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }), {
    paths: native({ escapes: "no" }),
});
export declare function states(paths: string[]): string[];
/** The digest of the contents of each path for the store, for a folder of the names in it. `absent` if there is nothing. */
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }), {
    paths: native({ escapes: "no" }),
});
export declare function digests(paths: string[]): string[];
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }), {
    data: native({ escapes: "no" }),
});
export declare function digest(data: uint8[]): string;
/** The value of a variable of the environment in a list, empty if it is not set. */
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function variable(name: string): string[];
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function cargoGraph(folder: string): string[];
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function dependency(folder: string, packageFolder: string): string[];
// Diagnostic and the first gated module that requires a missing feature.
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }), {
    modules: native({ escapes: "no" }),
});
export declare function feature(folder: string, alias: string, modules: string[]): string[];
