import { Clone, Add } from "lang:capabilities";
import { has } from "lang:comptime";
function list<U extends Clone>(v: U): U[] {
    return [v.clone()];
}
function show<T extends Clone>(x: T): uint32 {
    if (has<Add>(x)) {
        const all: T[] = list(x);
        return all.len();
    }
    return 0;
}
export function run(): uint32 {
    return show<int32 | boolean>(1);
}
