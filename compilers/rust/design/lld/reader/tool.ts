/** [lld]
 * Owns: Process execution, environment, file observations and temporary directory lifetime.
 * Excludes: Cargo and Rustdoc decisions, JSON and inspection keys.
 */

import { attr, native } from "lang:attributes";

attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function version(): string;
/** Forget successful process answers when a new reader starts. */
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function begin(): void;
/** Run without a shell and return UTF-8 stdout. On failure report stderr. Only remember successful reads when asked. Variables are alternating names and values. */
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }), {
    args: native({ escapes: "no" }),
    variables: native({ escapes: "no" }),
});
export declare function run(
    folder: string,
    program: string,
    args: string[],
    variables: string[],
    remember: boolean,
): string;
/** All environment names and values in alternating order. */
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function environment(): string[];
/** The start of an observation in the same clock as file changes. */
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function stamp(): string;
/** Whether a file changed at or after the supplied instant. */
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }), {
    paths: native({ escapes: "no" }),
});
export declare function changed(paths: string[], since: string): boolean;
/** Create an exclusive temporary directory inside the given folder. */
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function work(folder: string): string;
/** Release only a directory acquired by work in this process. */
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function release(folder: string): void;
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
