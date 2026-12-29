import { attr, native } from "lang:attributes";
import { receive as nativeRead, send as nativeWrite } from "../native/io.rs";
import { descriptors } from "../native/wait.rs";

attr(native({ binds: nativeRead, thread: "any", fails: true, reenters: false, requires: "nothing" }), {
    bytes: native({ escapes: "no", writes: ["contents", "none"] }),
});
export declare function receive(fd: int32, bytes: mut<Slice<uint8>>, position: int64 | null): uint32 | null;

attr(native({ binds: nativeWrite, thread: "any", fails: true, reenters: false, requires: "nothing" }), {
    data: native({ escapes: "no" }),
});
export declare function send(fd: int32, data: Slice<uint8>, position: int64 | null): uint32 | null;

attr(native({ binds: descriptors, thread: "any", fails: true, reenters: false, requires: "nothing" }), {
    fds: native({ escapes: "no" }),
    writing: native({ escapes: "no" }),
});
export declare function wait(fds: Slice<int32>, writing: Slice<boolean>, milliseconds: int32): uint32[];
