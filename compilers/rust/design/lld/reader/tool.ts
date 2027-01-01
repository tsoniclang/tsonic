/** [lld]
 * Owns: What the command asks of Cargo, rustdoc and the file system.
 * Excludes: Reading the answers and reusing them.
 * Give public Rust functions concrete Vec<String> results for lists of text.
 * Hand the finished inspection to the action. Move its strings into the rows of a request.
 * Inputs and documentation can borrow the inspection for their single use.
 * Resolve normal feature rows against Cargo metadata once for the target application.
 * Select normal libraries and host macros separately, applying feature switches only to members.
 * For native files, give Rustdoc the package environment and enabled features from the selected Cargo graph.
 */

import { attr, native } from "lang:attributes";

attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function version(): string;
/** Starts a new reader. Forgets all answers of the tools, so each reader asks every question once. */
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function begin(): void;
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function toolVersion(folder: string, name: string): string;
/** The target that Cargo builds for: CARGO_BUILD_TARGET, else the system of the compiler. Fails if there is none. */
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function targetTriple(folder: string): string;
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function manifest(folder: string): string[];
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function roots(folder: string): string[];

/**
 * The question that a document answers, its package, version and variant text, the identity of the package, the name, the
 * version and the folder of the crate, the folder for relative source names, the lock, the count and paths of settings, then the versions of the crate that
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
/** File bytes or sorted UTF-8 directory entry names separated by zero bytes. */
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function contents(path: string): uint8[];
/** The value of a variable of the environment in a list, empty if it is not set. */
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function variable(name: string): string[];
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function cargoGraph(folder: string): string[];
/**
 * Select the native source owner by canonical manifest path. Return crate
 * for the inspected package's own library, or the unique normal direct
 * alias for another package. Both selections use the resolved Cargo graph.
 */
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function dependency(folder: string, packageFolder: string): string[];
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }), {
    modules: native({ escapes: "no" }),
});
export declare function feature(folder: string, alias: string, modules: string[]): string[];
