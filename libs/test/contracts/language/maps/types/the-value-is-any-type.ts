import { Map } from "common:collections";
class Task1 { name: string; constructor() { this.name = "a"; } }
export function run<T>(a: Map<string, T>, b: Map<int32, Task1>, c: Map<string, Map<string, int32[]>>): uint32 { return a.len() + b.len() + c.len(); }