import { Copy } from "lang:capabilities";
import { has } from "lang:comptime";

function touch<T>(x: mut<T>): void {}
function use<T>(x: mut<T>, count: int32): void {
    if (!has<Copy>(x)) return;
    let i = 0;
    while (i < count) {
        x.clone();
        touch(x);
        i += 1;
    }
}
