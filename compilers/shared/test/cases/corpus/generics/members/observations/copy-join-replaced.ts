import { Copy } from "lang:capabilities";
import { has } from "lang:comptime";

function use<T>(x: mut<T>, replacement: owned<T>, change: boolean): void {
    if (!has<Copy>(x)) return;
    if (change) {
        x = move(replacement);
    }
    x.clone();
}
