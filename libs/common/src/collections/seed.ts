import { Mixer } from "./mixer";

// Evaluation cannot depend on process state. The insertion chain, never
// bucket placement, is the persistent representation.
export function seed(): uint64 {
    return 0x243f6a8885a308d3;
}

export function keyed(text: string, key: uint64): uint32 {
    let state = new Mixer(key);
    for (const scalar of text) {
        state.mix(scalar.code);
    }
    return state.finish();
}
