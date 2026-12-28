import { black_box } from "std::hint";

export function keep(value: uint32): uint32 {
    return black_box<uint32>(value);
}
