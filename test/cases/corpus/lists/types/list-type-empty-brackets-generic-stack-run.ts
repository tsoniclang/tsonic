class Stack<T> {
    private items: T[];
    constructor() { this.items = []; }
    push(this: mut<Stack<T>>, value: owned<T>): void { this.items.push(move(value)); }
    size(): uint32 { return this.items.len(); }
    top(): borrow<T, this> { return this.items[this.items.len() - 1]; }
    clear(this: mut<Stack<T>>): void { this.items.clear(); }
}
export function run(value: int32): int32 {
    let all = new Stack<int32>();
    all.push(1);
    all.push(value);
    const last: int32 = all.top().clone();
    all.clear();
    return all.size() === 0 ? last : -1;
}