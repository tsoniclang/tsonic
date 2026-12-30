import { Send } from "lang:capabilities";
import { once } from "lang:ownership";
import { print } from "./console.js";

type Job = once<() => int32> & Send;
function number(): int32 {
    return 42;
}
function fire(job: owned<once<() => int32>>): int32 {
    return job();
}
function receive(job: owned<Job>): int32 {
    return fire(move(job));
}
function begin(job: owned<(() => int32) & Send>): int32 {
    return receive(move(job));
}

interface Shape {
    height(): int32;
    width(): int32;
}
class Box implements Shape {
    height(): int32 {
        return 3;
    }
    width(): int32 {
        return 7;
    }
}
function size(shape: owned<Shape>): int32 {
    return shape.height() * shape.width();
}

export function main(): void {
    const job: (() => int32) & Send = number;
    print(`job ${begin(move(job))}`);
    const shape: Shape & Send = new Box();
    print(`area ${size(move(shape))}`);
}
