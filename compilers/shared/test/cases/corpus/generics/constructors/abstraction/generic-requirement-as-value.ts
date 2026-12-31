import { typefn } from "lang:comptime";
interface Mappable<F extends typefn<1>> {
    map<T>(value: owned<F<T>>): origins<F<T>, value>;
}
function use<F extends typefn<1>>(value: Mappable<F>): void {}
