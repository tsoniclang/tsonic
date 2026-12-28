import { Mutex, condition } from "common:mutex";

export function main(): void {
    const first = new Mutex<uint32>(1);
    const second = new Mutex<uint32>(2);
    const set = condition(first);
    let other = second.lock();
    set.notifyOne();
    set.notifyAll();
    try { set.wait(other); }
    catch {
        other.value += 1;
        if (other.value !== 3) throw new Error("Grant lost");
        return;
    }
    throw new Error("Foreign lock accepted");
}
