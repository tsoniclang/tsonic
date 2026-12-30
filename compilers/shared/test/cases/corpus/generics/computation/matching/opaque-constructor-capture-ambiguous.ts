import { typefn } from "lang:comptime";
class Box<Item> {}
type Peel<F extends typefn<1>, X> = X extends F<infer T> ? T : never;
export function run(): int32 {
    return 0;
}
