import { attr, native } from "lang:attributes";
import { Plain } from "lang:capabilities";
import { type Pointer } from "platform:pointers";
export { Pointer } from "platform:pointers";

attr(native({ runtime: "pointer.address", types: [{ takes: "any" }], fails: false, reenters: false, thread: "any", requires: { text: "Keep the source live and stationary through the last raw access and respect the bounds and access rights of the slice." } }), { source: native({ escapes: "no", writes: ["none", "none"] }) });
export declare function address<T extends Plain>(source: mut<Slice<T>>): Pointer<T>;
