import { typefn } from "lang:comptime";
function read<F extends typefn<1>, T>(value: F<T>): F<T> {
    return value;
}
