import type { Grid } from "./shape";
import type { At } from "./device";
import type { NativeQueue } from "platform:gpu";

export declare function run(queue: NativeQueue, grid: Grid, kernel: (at: At) => void): void;
