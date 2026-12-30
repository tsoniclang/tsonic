import { typefn } from "lang:comptime";

class Pair<A, B> {}
class App<F extends typefn<1> = Pair> {}

export function run(): int32 {
    return 7;
}
