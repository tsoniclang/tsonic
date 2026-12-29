import { attr, native } from "lang:attributes";
import { Copy } from "lang:capabilities";
import { Meter as Host } from "./meter.mojo";

attr(native({ binds: Host, category: "handle", identity: true }), {
    constructor: native({ thread: "any", requires: "nothing", fails: false, reenters: false })
});
export declare class Meter implements Copy {
    constructor(start: uint32);
}
export function make(): Meter { return new Meter(3); }
