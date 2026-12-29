import { attr, native } from "lang:attributes";

// Command version and declared Cargo fields. A nonempty first element describes a read or parse failure.
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function version(): string;
// The version response of a required inspection tool, empty if it cannot run.
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function toolVersion(folder: string, name: string): string;
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function manifest(folder: string): string[];
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function roots(folder: string): string[];

attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function documentation(folder: string, alias: string, producer: string): string[];
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function cargoGraph(folder: string): string[];
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function dependency(folder: string, packageFolder: string): string[];
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }), {
    modules: native({ escapes: "no" }),
});
export declare function application(folder: string, modules: string[]): string[];
// Diagnostic and the first gated module that requires a missing feature.
attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }), {
    modules: native({ escapes: "no" }),
});
export declare function feature(folder: string, alias: string, modules: string[]): string[];
