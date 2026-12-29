import { attr, native } from "lang:attributes";

attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function image(path: string, limit: uint32): uint8[];

attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }), {
    bytes: native({ escapes: "no" }),
});
export declare function digest(bytes: uint8[]): string;

attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function evaluated(project: string, framework: string): string[];

attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function projectImage(evaluation: string): string;

attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function pack(root: string, version: string, target: string): string[];

attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function assets(project: string, target: string, evaluation: string): string[];

attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function publicToken(hex: string): string;

attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }), {
    paths: native({ escapes: "no" }),
    rows: native({ escapes: "no" }),
});
export declare function inspectFields(
    tools: string,
    reference: string,
    assembly: string,
    paths: string[],
    rows: string[],
): string[];
