export class Box { call: (n: int32) => void; constructor(call: owned<(n: int32) => void>) { this.call = move(call); } }
export declare function get(): Box;