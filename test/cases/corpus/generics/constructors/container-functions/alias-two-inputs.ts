type Many<T> = T[];
class Box<T> { items: Many<T>; constructor() { this.items = []; } }
export function run(a: owned<Box<() => int32>>, b: owned<Box<() => int32>>, first: boolean): Box<() => int32> { if (first) return move(a); return move(b); }