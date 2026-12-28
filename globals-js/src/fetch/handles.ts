import { ImplicitlyCopyable } from "lang:capabilities";

export {
    NativeBlob,
    NativeFetchGuard,
    NativeFormData,
    NativeHeaders,
    NativeRequest,
    NativeResponse
} from "./host.js";
// Opaque platform fetch handles shared by the public fetch wrappers.

// Only this library can prepare a platform input.
export class FetchInput<T extends ImplicitlyCopyable> {
    value: T | null;
    constructor() { this.value = null; }
    get(): T {
        const result = this.value;
        if (result === null) throw new Error("ERR_INVALID_ARG_VALUE: The fetch adapter must supply a handle before reading FetchInput");
        return result;
    }
}
