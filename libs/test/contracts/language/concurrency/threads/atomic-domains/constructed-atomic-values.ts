import { Atomic } from "common:atomic";
export function run(): boolean {
    const flag = new Atomic<boolean>(true);
    const n = new Atomic<uint8>(255);
    return flag.load() && n.load() === 255;
}