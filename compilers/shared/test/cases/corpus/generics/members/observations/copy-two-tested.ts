import { Copy } from "lang:capabilities";
import { has } from "lang:comptime";

function consume<U extends Copy>(first: U, second: U): void {}
function use<T>(x: T, y: T): void {
    if (has<Copy>(x) && has<Copy>(y)) {
        consume(x, y);
    }
}
export function run(): int32 {
    use(1, 2);
    return 5;
}
