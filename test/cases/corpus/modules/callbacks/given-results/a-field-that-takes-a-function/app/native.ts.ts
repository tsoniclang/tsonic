export class Box { call: (next: owned<() => void>) => void; constructor(call: owned<(next: owned<() => void>) => void>) { this.call = move(call); } }
export declare function get(): Box;