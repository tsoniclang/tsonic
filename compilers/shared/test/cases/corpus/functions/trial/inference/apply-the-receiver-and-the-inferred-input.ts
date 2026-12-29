class Box<T> {
    value: T;
    constructor(value: owned<T>) { this.value = move(value); }
    map<U>(input: U, op: (x: T, y: U) => int32): int32 { return op(this.value, input); }
}
export function run(flag: boolean, n: int32): int32 {
    const box = new Box<boolean>(flag);
    return box.map(int8(n), (enabled, arg) => enabled ? int32(arg) : 0);
}