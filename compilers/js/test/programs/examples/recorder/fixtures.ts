import { drop } from "lang:classes";
import { closed } from "./events.ts";

export class Pixel {
    red: int32;
    constructor(red: int32) {
        this.red = red;
    }
}

export class Microphone {
    count: uint32;
    constructor() {
        this.count = 0;
    }
    read(this: mut<Microphone>): float32 {
        this.count += 1;
        return float32(this.count);
    }
}

export class Recorder {
    @drop
    release(this: mut<Recorder>): void {
        closed();
    }
}
