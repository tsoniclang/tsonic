import { unitWord } from "platform:hash";
import { unitLength, usesUtf16 } from "../text/units";
import { Mixer } from "./mixer";

export function keyed(text: string, key: uint64): uint32 {
    const length = unitLength(text);
    const stride: uint32 = usesUtf16() ? 2 : 4;
    let state = new Mixer(key);
    let offset: uint32 = 0;
    while (offset < length) {
        state.mix(unitWord(text, offset));
        // The final step may end exactly at the uint32 limit.
        if (length - offset <= stride) {
            break;
        }
        offset += stride;
    }
    state.mix(length);
    return state.finish();
}
