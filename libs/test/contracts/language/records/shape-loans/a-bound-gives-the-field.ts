import { byteCount } from "common:text";
class User { age: int32; name: string; constructor(name: string) { this.age = 2; this.name = name; } }
function size<T extends { name: string }>(x: T): uint32 { return x.name.byteCount(); }
export function run(): boolean { return size(new User("ab")) === 2 && size({ name: "abc" }) === 3; }