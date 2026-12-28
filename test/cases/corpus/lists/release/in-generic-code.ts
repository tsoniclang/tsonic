class File { constructor() {} @finish close(this: owned<File>): void {} }
class Stack<T> { items: T[]; constructor() { this.items = []; } push(this: mut<Stack<T>>, value: owned<T>): void { this.items.push(move(value)); } }
export function run(): void { let all = new Stack<File>(); all.push(new File()); }