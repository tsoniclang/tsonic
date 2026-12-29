import { Bag } from "lib";
export function run(): Bag<int32> { const b = new Bag<int32>(); return b.clone(); }