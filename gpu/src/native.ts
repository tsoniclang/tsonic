import type { Grid } from "./shape";
import type { At } from "./device";
import type { NativeQueue } from "./memory";

export declare function each(queue: NativeQueue, count: uint32, kernel: (at: At) => void): void;
export declare function eachPlane(queue: NativeQueue, width: uint32, height: uint32, kernel: (at: At) => void): void;
export declare function eachSpace(queue: NativeQueue, width: uint32, height: uint32, depth: uint32, kernel: (at: At) => void): void;
export declare function run(queue: NativeQueue, grid: Grid, kernel: (at: At) => void): void;
