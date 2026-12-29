import * as other from "./language.ts";
class One implements other.Reading<int32>, Other<int32> { value: int32; constructor() { this.value = 1; } count(): uint32 { return 1; } read(): int32 { return this.value; } }
export function main(): void { const x = new One(); const all = x.read(); }
interface Other<T> { read(): T; }
