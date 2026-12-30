import { typefn } from "lang:comptime";

class Box<T> {}
class App<F extends typefn<1> = Box> {}

function answer(x: App<Box>): int32 {
    return 7;
}

export function run(): int32 {
    return answer(new App());
}
