import { Word, init, load, compareExchange } from "lang:atomic";
class Alarm {
    private readonly state: Word<uint32>;
    constructor() {
        this.state = init<uint32>(0);
    }
    close(): boolean {
        return compareExchange<uint32, 4, 4>(this.state, 0, 1) === 0;
    }
    fire(): boolean {
        return compareExchange<uint32, 4, 4>(this.state, 0, 2) === 0;
    }
    cancelled(): boolean {
        return load<uint32, 4>(this.state) === 1;
    }
}
export function main(): void {
    const timer = new Alarm();
    if (!timer.close() || timer.fire() || !timer.cancelled()) {
        throw new Error("Fire");
    }
}
