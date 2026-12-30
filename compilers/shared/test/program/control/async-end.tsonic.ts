import { NativeSlots } from "../../../src/source/facts.js";

export function endProtocol(waits: boolean): NativeSlots {
    return new NativeSlots(false, false, false, false, waits);
}
