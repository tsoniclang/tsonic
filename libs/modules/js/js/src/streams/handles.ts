export {
    NativeReadableStream,
    NativeReadableStreamDefaultController,
    NativeReadableStreamDefaultReader,
    NativeTransformStreamDefaultController,
    NativeWritableStreamDefaultController,
    NativeWritableStreamDefaultWriter,
} from "./host.js";
// Opaque platform stream handles shared by the public stream wrappers.

// A resource-backed source ends when the last handle releases it.
export interface StreamLifetime {
    finish(): void;
}
