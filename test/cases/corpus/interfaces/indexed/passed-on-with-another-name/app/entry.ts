import { Row } from "./names.ts";
class Two implements Row<int32> { value: int32; constructor() { this.value = 1; } count(): uint32 { return 2; } at(position: uint32): borrow<int32, this> { return this.value; } }
function total(items: Row<int32>): uint32 { let all: uint32 = 0; for (const item of items) all = all + 1; return all; }
export function main(): void { const items: int32[] = [1]; const all = total(new Two()) + total(items); }