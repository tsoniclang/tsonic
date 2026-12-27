class Box<T extends ImplicitlyCopyable> {
    value: T;
    constructor(value: T) { this.value = value; }
    get(): T { return this.value; }
}
export function run(flag: boolean): int32 {
    const a = new Box<boolean>(flag);
    const b = new Box<int32>(42);
    return a.get() ? b.get() : 0;
}