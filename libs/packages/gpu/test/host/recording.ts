import { contains } from "common:text";
import { Gpu } from "gpu:core";

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) {
        throw new Error("No device");
    }
    if (!gpu.has("recording")) {
        return;
    }
    const a = gpu.buffer<uint32>([1, 2, 3]);
    const b = gpu.empty<uint32>(3);
    const actions = gpu.record(q => {
        a.fill(37);
        a.copyTo(b);
        q.each(3, at => {
            const cells = at.cells(b);
            cells.store(at.index, cells.load(at.index) + 1);
        });
    });
    const original = await a.read();
    if (original[0] !== 1 || original[2] !== 3) {
        throw new Error("Recording executed eagerly");
    }
    gpu.replay(actions);
    for (const x of await b.read()) {
        if (x !== 38) {
            throw new Error("First replay");
        }
    }
    b.fill(0);
    const other = gpu.queue();
    other.after(gpu.mark());
    other.replay(actions);
    await other.done();
    for (const x of await b.read()) {
        if (x !== 38) {
            throw new Error("Second replay");
        }
    }
    const c = other.empty<uint32>(3);
    let failures: uint32 = 0;
    try {
        gpu.record(q => a.copyTo(c));
    } catch (error) {
        failures += 1;
    }
    try {
        gpu.record(q => c.copyTo(b));
    } catch (error) {
        failures += 1;
    }
    try {
        gpu.record(q => {
            q.record(g => a.fill(4));
        });
    } catch (error) {
        failures += 1;
    }
    if (failures !== 3) {
        throw new Error("Cross-queue or nested recording");
    }
    let refused = false;
    try {
        gpu.record(q => {
            throw new Error("record refused");
        });
    } catch (error) {
        refused = error.message.contains("record refused");
    }
    if (!refused) {
        throw new Error("Lost recording error");
    }
    a.fill(10);
    if ((await a.read())[0] !== 10) {
        throw new Error("Queue remained in capture");
    }
}
