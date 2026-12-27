export class See { v: borrow<int32, v>; constructor(v: int32) { this.v = v; } }
export declare function seen<T>(x: owned<T>): origins<See, { v: x }>;