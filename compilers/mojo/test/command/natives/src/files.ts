import { kind as nativeKind } from "./files/__init__.mojo";
import { attr, native } from "lang:attributes";
attr(native({ binds: nativeKind, requires: "nothing", thread: "program" }));
export declare function kind(): string;
