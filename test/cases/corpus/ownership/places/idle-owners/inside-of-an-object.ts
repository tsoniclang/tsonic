class Box<T extends Copyable> { value: T; constructor(value: owned<T>) { this.value = move(value); } }
export function run<T extends Copyable>(a: T): void { const b = new Box<T>(copy(a)); }