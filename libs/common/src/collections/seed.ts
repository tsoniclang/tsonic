import { Mixer } from "./mixer";

// Evaluation cannot depend on process state. The insertion chain, never
// bucket placement, is the persistent representation.
export function keyed(text: string): uint32 {
    let state = new Mixer(0x243f6a8885a308d3);
    for (const scalar of text) {
        state.mix(scalar.code);
    }
    return state.finish();
}
