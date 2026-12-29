import { listen as nativeListen } from "./listener.mojo";
import { attr, native } from "lang:attributes";
attr(native({ binds: nativeListen, fails: true, reenters: true, thread: "program", requires: "nothing" }), {
    f: native({ keeps: true, calls: ["during"], accepts: "passes" }),
});
export declare function listen(f: owned<() => void>): void;
