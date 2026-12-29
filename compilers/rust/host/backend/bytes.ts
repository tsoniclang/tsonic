// An input of the compiler from the bytes of a file.
import { InputBytes } from "@platform/input";

export function input(content: owned<uint8[]>): InputBytes {
    return new InputBytes(move(content));
}
