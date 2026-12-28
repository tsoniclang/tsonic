import { Plain } from "lang:capabilities";
import { unsafe } from "lang:unsafe";
import { Pointer, address } from "common:pointers";

export { Pointer, Allocator, Heap, AllocatedList, AllocatedBox } from "common:pointers";

export function pointer<T extends Plain>(source: mut<Slice<T>>): Pointer<T> {
    return unsafe(() => address<T>(source));
}
