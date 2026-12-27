export class Box { call: () => void; constructor(call: owned<() => void>) { this.call = move(call); } }
export declare function pass(x: owned<Box>): Box;
export declare function record(n: int32): void;
export declare function drain(): int32;