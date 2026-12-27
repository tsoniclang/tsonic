import * as other from "./language.ts";
class One implements other.Indexed<int32>, Indexed<int32> { value: int32; constructor() { this.value = 1; } count(): uint32 { return 1; } at(position: uint32): borrow<int32, this> { return this.value; } }
export function main(): void { let all: int32 = 0; for (const item of new One()) all = all + item; }