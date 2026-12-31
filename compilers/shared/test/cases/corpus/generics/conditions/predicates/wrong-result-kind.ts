import { condition, typefn } from "lang:comptime";
type Flag<E> = boolean;
type Check<C extends typefn<1, condition>, E, X extends C<E>> = X;
type Bad = Check<Flag, int32, int32>;
