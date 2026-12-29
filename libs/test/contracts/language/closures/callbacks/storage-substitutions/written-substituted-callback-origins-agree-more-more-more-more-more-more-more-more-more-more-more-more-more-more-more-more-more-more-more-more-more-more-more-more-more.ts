import { Atomic } from "common:atomic";

    
    
    class P {}
    @reference class R {}
    interface Shape { area(): int32; }
    class View {
        value: borrow<int8, x>;
        constructor(x: int8) { this.value = x; }
    }
    class Box<T> {
        item: T;
        constructor(item: owned<T>) { this.item = move(item); }
    }
    function app<T>(f: (v: owned<T>) => T, x: owned<T>): origins<T, x> {
        return f(move(x));
    }

            type Item = Atomic<int32>;
            function id(x: owned<Item>): Item { return move(x); }
            function named(x: owned<Item>): void { app<Item>(id, move(x)); }
            function arrow(x: owned<Item>): void { app<Item>((v) => move(v), move(x)); }
        export function main(): void {}