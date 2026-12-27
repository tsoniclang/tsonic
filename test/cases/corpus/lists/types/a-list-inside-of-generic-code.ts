class Stack<T> {
    private items: T[];
    constructor() { this.items = []; }
    push(this: mut<Stack<T>>, value: owned<T>): void { this.items.add(move(value)); }
    size(): uint32 { return this.items.count; }
    top(): borrow<T, this> { return this.items[this.items.count - 1]; }
    clear(this: mut<Stack<T>>): void { this.items.clear(); }
}
export function run(): string { let all = new Stack<string>(); all.push("a"); all.push("b"); const last = copy(all.top()); all.clear(); return last; }