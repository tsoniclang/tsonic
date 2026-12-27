export class Tag<T> { n: int32; constructor() { this.n = 0; } }
export declare function take(x: owned<Tag<() => void>>): void;