import { attr, native } from "lang:attributes";

    attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }), { t: native({ escapes: "no", writes: ["contents", "none"] }) });
export declare function reset(t: mut<Tx>): void;
    class Tx {
        id: int32;
        constructor(n: int32) { this.id = n; }
        @finish end(this: owned<Tx>): void { reset(this); }
    }
export function main(): void {}