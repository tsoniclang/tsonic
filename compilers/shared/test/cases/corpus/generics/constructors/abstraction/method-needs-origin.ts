import { typefn } from "lang:comptime";
class Wrap<F extends typefn<1>> {
    apply<T>(value: owned<F<T>>): F<T> {
        return move(value);
    }
}
