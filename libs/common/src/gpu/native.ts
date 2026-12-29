import { attr, native } from "lang:attributes";
import type { Grid } from "./shape";
import type { At } from "./device";
import type { NativeQueue } from "platform:gpu";

attr(native({ runtime: "gpu.launch", fails: true, reenters: false, thread: "program", requires: "nothing" }), {
    kernel: native({ escapes: "no", accepts: "kernel", calls: ["during", "repeated"] }),
});
export declare function run(queue: NativeQueue, grid: Grid, kernel: (at: At) => void): void;
