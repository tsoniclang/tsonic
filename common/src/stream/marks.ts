import { Mutex } from "lang:threads";
import { slot, executor } from "platform:loop";
import { Marks } from "../stream";

class Defaults {
    readonly marks: Mutex<Marks>;
    constructor() { this.marks = new Mutex<Marks>(new Marks()); }
}

function create(): Defaults { return new Defaults(); }

export function getDefaultHighWaterMark(objectMode: boolean): uint32 {
    const state = slot<Defaults>(executor, create);
    using guard = state.value.marks.lock();
    return guard.value.get(objectMode);
}

export function setDefaultHighWaterMark(objectMode: boolean, value: uint32): void {
    const state = slot<Defaults>(executor, create);
    using guard = state.value.marks.lock();
    guard.value.set(objectMode, value);
}
