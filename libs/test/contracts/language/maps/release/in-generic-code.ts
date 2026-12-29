import { Map } from "common:collections";
class File { constructor() {} @finish close(this: owned<File>): void {} }
class Names<T> { items: Map<string, T>; constructor() { this.items = new Map<string, T>(); } add(this: mut<Names<T>>, value: owned<T>): void { this.items.set("a", move(value)); } }
export function run(): void { let all = new Names<File>(); all.add(new File()); }