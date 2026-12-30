import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";
function bad<T>(x: mut<T>, replacement: owned<T>): void {
    if (has<Clone>(x)) {
        x = move(replacement);
        x.clone();
    }
}
