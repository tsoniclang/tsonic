class Box<T> {
    item: T;
    constructor(item: owned<T>) { this.item = move(item); }
}
function grow<T>(value: owned<T>): void { grow(new Box<T>(move(value))); }
export function main(): void { grow(1); }