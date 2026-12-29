import { Box, Key } from "./box";
import { Camera } from "./model";

function check(a: Key, b: Key | null): boolean {
    return b !== null && a === b;
}

export function main(): void {
    let first = new Box<int32>();
    first.push(23);
    let second = new Box<Camera>();
    second.push(new Camera(4));
    const message = second.echo<string>("hello");
    if (first.read() + second.read().n !== 27 || message !== "hello") {
        throw new Error("wrong item");
    }
    const a = new Key(7);
    checkContainers(a);
    const b = a;
    if (!check(a, b) || check(a, new Key(7)) || check(a, null)) {
        throw new Error("nullable identity");
    }
    let handles = new Box<Key>();
    handles.push(a);
    if (handles.read() !== a || handles.read() === new Key(7)) {
        throw new Error("generic identity");
    }
}

function checkContainers(a: Key): void {
    let texts = new Box<string>();
    texts.push("hello");
    if (texts.read() !== "hello") {
        throw new Error("text");
    }
    let numbers = new Box<int32[]>();
    numbers.push([1, 2]);
    if (numbers.read()[1] !== 2) {
        throw new Error("numbers");
    }
    let lists = new Box<Key[]>();
    lists.push([a]);
    if (lists.read()[0] !== a) {
        throw new Error("nested handle");
    }
}
