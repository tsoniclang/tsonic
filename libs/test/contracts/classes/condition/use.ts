import { Mutex, Condvar } from "common:mutex";
import { scope } from "common:threads";

export function main(): void {
    const first = new Mutex<uint32>(1);
    const second = new Mutex<uint32>(2);
    const set = new Condvar();
    scope(group => {
        let g = first.lock();
        group.spawn(() => {
            let writer = first.lock();
            writer.value = 2;
            set.notifyOne();
        });
        while (g.value === 1) {
            set.wait(g);
        }
    });
    let other = second.lock();
    set.notifyOne();
    set.notifyAll();
    try {
        set.wait(other);
    } catch (e) {
        if (e.message !== "The condition belongs to another mutex") {
            throw move(e);
        }
        other.value += 1;
        if (other.value !== 3) {
            throw new Error("Grant lost");
        }
        return;
    }
    throw new Error("Foreign lock accepted");
}
