import { Deque } from "lib";
class File { readonly n: int32; constructor(n: int32) { this.n = n; } @finish close(this: owned<File>): void { } }
export function run(d: Deque<File>): uint32 { return d.count(); }