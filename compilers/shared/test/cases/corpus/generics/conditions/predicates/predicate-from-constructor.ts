import { condition, typefn } from "lang:comptime";
import { Copy } from "lang:capabilities";
interface Source<out E> {
    next(): E;
}
class One implements Source<int32>, Copy {
    next(): int32 {
        return 1;
    }
}
type Needs<E> = Source<E> & Copy;
type Check<C extends typefn<1, condition>, E, X extends C<E>> = X;
function read(x: Check<Needs, int32, One>): int32 {
    return x.next();
}
export function run(): int32 {
    return read(new One());
}
