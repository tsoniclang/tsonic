import { typefn } from "lang:comptime";
type Wrong<F extends typefn<[Label: _, Label: _]>> = int32;
