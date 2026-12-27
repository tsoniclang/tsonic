class View { x: borrow<int32, x>; constructor(x: int32) { this.x = x; } }
type Many<T> = T[];
class Box<T> { items: Many<T>; constructor() { this.items = []; } }
export function run(a: owned<Box<View>>, b: owned<Box<View>>, first: boolean): Box<View> { if (first) return move(a); return move(b); }