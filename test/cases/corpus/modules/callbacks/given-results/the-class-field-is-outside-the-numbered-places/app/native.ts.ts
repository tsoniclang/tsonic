export class Box { call: (n: int32) => void; constructor(call: owned<(n: int32) => void>) { this.call = move(call); } }
export declare function pass(x: owned<Box>): Box;
export declare function record(n: int32): void;
export declare function drain(): int32;