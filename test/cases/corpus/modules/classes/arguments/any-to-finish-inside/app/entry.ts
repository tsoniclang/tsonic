import { Deque } from "lib";
class File { readonly n: int32; constructor(n: int32) { this.n = n; } @finish close(this: owned<File>): void { } }
class Box { f: File; constructor(f: owned<File>) { this.f = move(f); } }
export function run(d: Deque<Box>): uint32 { return d.count(); }