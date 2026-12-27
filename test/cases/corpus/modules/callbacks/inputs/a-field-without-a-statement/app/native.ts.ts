export class Box { call: () => void; constructor(call: owned<() => void>) { this.call = move(call); } }
export declare function take(x: owned<Box>): void;