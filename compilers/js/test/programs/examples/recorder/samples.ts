import { comptime } from "lang:comptime";
import { Microphone } from "./fixtures.ts";

export function readSamples<N extends comptime<uint32>>(microphone: mut<Microphone>): float32[N] {
    let samples = new float32[N]();
    for (let index: uint32 = 0; index < N; index += 1) {
        samples[index] = microphone.read();
    }
    return move(samples);
}
