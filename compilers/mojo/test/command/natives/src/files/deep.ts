import { depth as nativeDepth } from "./deep.mojo";
import { attr, native } from "lang:attributes";
attr(native({ binds: nativeDepth, requires: "nothing", thread: "program" }));
export declare function depth(): uint8;
