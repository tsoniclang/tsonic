import { attr, native } from "lang:attributes";
import { Plain } from "lang:capabilities";
import { unsafe } from "lang:unsafe";
import { Pointer, address } from "common:pointers";

export {
    Pointer,
    pointerAt,
    MappedRegion,
    readVolatile,
    writeVolatile,
    Allocator,
    Heap,
    AllocatedList,
    AllocatedBox,
} from "common:pointers";

attr(
    native({
        requires: {
            text: "Keep the source live and stationary through the last raw access and respect the bounds and access rights of the slice.",
        },
    }),
);
export function pointer<T extends Plain>(source: mut<Slice<T>>): Pointer<T> {
    return unsafe(() => address<T>(source));
}
