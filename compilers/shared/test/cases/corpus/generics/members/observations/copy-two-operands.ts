import { Copy } from "lang:capabilities";
import { has } from "lang:comptime";

function consume<U extends Copy>(first: U, second: U): void {}
function use<T>(x: T, y: T): void {
    if (has<Copy>(x)) {
        consume(x, y);
    }
}
