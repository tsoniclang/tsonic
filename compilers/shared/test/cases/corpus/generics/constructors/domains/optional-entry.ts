import { typefn } from "lang:comptime";
interface Tag {}
type Bad<F extends typefn<[X?: Tag]>> = int32;
