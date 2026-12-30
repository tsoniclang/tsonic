import { typefn } from "lang:comptime";
class Box<T> {}
function use<F extends typefn<1> = Box>(): void {}
