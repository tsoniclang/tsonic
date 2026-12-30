import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";

function take<U extends Clone>(x: U): void {}

function use<T>(x: T, y: T): void {
    if (has<Clone>(x)) {
        return;
    }
    take(x);
}
