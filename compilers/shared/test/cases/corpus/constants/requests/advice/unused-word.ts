import { Word } from "lang:atomic";
class Size<T> {
    readonly n: uint32;
    constructor(n: uint32) { this.n = n; }
}
const limit = new Size<Word<uint32>>(3);
export function run(): uint32 { return limit.n; }
