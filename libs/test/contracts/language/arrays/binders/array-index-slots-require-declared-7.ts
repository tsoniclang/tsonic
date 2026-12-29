import { Index } from "common:index";
type Test<F extends typefn<1>>=F<int32>;type Bad=Test<Index>;export function main(): void {}