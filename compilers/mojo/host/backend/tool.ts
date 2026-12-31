import {
    program as nativeProgram,
    runtime as nativeRuntime,
    version as nativeVersion,
    searched as nativeSearched,
    documentation as nativeDocumentation,
    contentOf as nativeContentOf,
} from "./tool.mojo";
import { attr, native } from "lang:attributes";

attr(native({ binds: nativeProgram, fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function program(): string;
attr(native({ binds: nativeRuntime, fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function runtime(): string;
attr(native({ binds: nativeVersion, fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function version(folder: string): string;
attr(native({ binds: nativeSearched, fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function searched(folder: string): string[];
attr(native({ binds: nativeDocumentation, fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function documentation(folder: string, path: string, beside: string): string;
attr(native({ binds: nativeContentOf, fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function contentOf(path: string): string;
