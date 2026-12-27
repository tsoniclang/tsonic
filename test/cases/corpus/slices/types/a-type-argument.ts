class Box<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } }
export function run(box: Box<Slice<int32>>): void {}