import { Arc } from "common:arc";
class Box<T> {
    item: T;
    other: Arc<T> | null;
    constructor(item: owned<T>) { this.item = move(item); this.other = null; }
}
function grow<T>(value: owned<T>): void { grow<Box<T> | null>(new Box<T>(move(value))); }
export function main(): void { grow(1); }