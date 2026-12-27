export class Microphone {
    count: uint32;
    constructor() { this.count = 0; }
    read(this: mut<Microphone>): float32 {
        this.count += 1;
        return float32(this.count);
    }
}