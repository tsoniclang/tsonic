import type { NativeQueue } from "./memory";

export declare class Mark implements ImplicitlyCopyable {
    reached(): Task<void>;
    until(next: Mark): Task<uint64>;
}

export declare class Steps implements ImplicitlyCopyable {}

export declare function mark(queue: NativeQueue): Mark;
export declare function after(queue: NativeQueue, point: Mark): void;
export declare function record(queue: NativeQueue, commands: () => void): Steps;
export declare function replay(queue: NativeQueue, steps: Steps): void;
