import { comptime } from "lang:comptime";
function identity<N extends comptime<uint32>>(value: uint32): uint32 {
    return value;
}
type Broken = float32[identity<3>];
