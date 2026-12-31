import { has } from "lang:comptime";
class Box<T> {}
function ask<T>(x: T): boolean {
    return has<Box<int32>>(x);
}
