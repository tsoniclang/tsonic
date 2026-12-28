import { EventEmitter, defaultMaxListeners } from "node:events";

export function main(): void {
    const emitter = new EventEmitter<string>();
    if (emitter.listenerCount("x") !== 0) throw new Error("count");
    if (emitter.getMaxListeners() !== defaultMaxListeners()) throw new Error("maximum");
}
