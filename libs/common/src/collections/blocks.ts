import { processSeed, unitWord } from "platform:hash";
import { unitLength } from "../text/units";
import { Mixer } from "./mixer";

export function keyed(text: string): uint32 {
    const length = unitLength(text);
    const stride: uint32 = 4;
    let state = new Mixer(processSeed());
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
