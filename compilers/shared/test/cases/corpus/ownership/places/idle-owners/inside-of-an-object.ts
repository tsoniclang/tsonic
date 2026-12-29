class Box<T extends Clone> { value: T; constructor(value: owned<T>) { this.value = move(value); } }
export function run<T extends Clone>(a: T): void { const b = new Box<T>(a.clone()); }