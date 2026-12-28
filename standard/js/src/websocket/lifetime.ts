import type { NativeTimer } from "../timers/handles";

export declare function launch(callback: owned<() => void>): NativeTimer;
