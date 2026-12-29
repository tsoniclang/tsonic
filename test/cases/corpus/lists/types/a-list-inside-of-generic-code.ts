class Stack<T> {
    private items: T[];
    constructor() { this.items = []; }
    push(this: mut<Stack<T>>, value: owned<T>): void { this.items.push(move(value)); }
    size(): uint32 { return this.items.len(); }
    top(): borrow<T, this> { return this.items[this.items.len() - 1]; }
    clear(this: mut<Stack<T>>): void { this.items.clear(); }
}
export function run(): string { let all = new Stack<string>(); all.push("a"); all.push("b"); const last = all.top().clone(); all.clear(); return last; }