class Box<T> { static readonly limit: uint32 = 3; readonly item: T; constructor(item: owned<T>) { this.item = move(item); } }
export function run(): uint32 { return Box.limit; }