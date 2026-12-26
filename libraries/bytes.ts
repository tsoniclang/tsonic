// An input of the compiler from the bytes of a file. `platform/backend/bytes.ts` has the code for Rust.
import type { InputBytes } from "@platform/input";

export declare function input(content: owned<uint8[]>): InputBytes;
