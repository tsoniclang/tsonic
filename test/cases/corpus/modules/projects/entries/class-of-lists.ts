class Box<T> { x: T; constructor(x: owned<T>) { this.x = move(x); } }
export function main(): Box<int32[]> { return new Box<int32[]>([1]); }