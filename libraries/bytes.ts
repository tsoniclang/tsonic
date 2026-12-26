// Transfer the input bytes to the shared compiler host.
import type { InputBytes } from "@platform/input";

export declare function input(content: owned<uint8[]>): InputBytes;
