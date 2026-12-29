import { startsWith } from "common:text";
import { Rc } from "common:rc";
import { EventEmitter, once } from "node:events";
import { PassThrough, Transform, getDefaultHighWaterMark, setDefaultHighWaterMark } from "node:stream";
import { setImmediate as turn } from "node:timers/promises";
import { stdout } from "node:process";

async function premature(task: owned<Task<void>>): Task<void> {
    try { await move(task); }
    catch (error) {
        if (!error.message.startsWith("ERR_STREAM_PREMATURE_CLOSE:")) throw move(error);
        return;
    }
    throw new Error("pending operation succeeded");
}

async function delayed(gate: owned<Rc<EventEmitter<string>>>, data: owned<uint8[]>): Task<uint8[]> {
    const release = once(gate.value, "release");
    gate.value.emit("entered", "");
    await move(release);
    return move(data);
}

async function backpressure(): Task<void> {
    const pass = new PassThrough();
    await pass.write("A");
    const next = pass.write("B");
    const last = pass.write("C");
    const end = pass.end();
    const again = pass.end();
    const done = pass.finished();
    await turn();
    const a = await pass.read();
    if (a === null || a[0] !== 65) throw new Error("first");
    await move(next);
    const b = await pass.read();
    if (b === null || b[0] !== 66) throw new Error("second");
    await move(last);
    await move(end);
    await move(again);
    const c = await pass.read();
    if (c === null || c[0] !== 67) throw new Error("third");
    if ((await pass.read()) !== null || (await pass.read()) !== null) throw new Error("EOF");
    await move(done);
    try { await pass.write("D"); }
    catch (error) {
        if (!error.message.startsWith("ERR_STREAM_WRITE_AFTER_END:")) throw move(error);
        return;
    }
    throw new Error("write after end succeeded");
}

async function closeWaiting(): Task<void> {
    const pass = new PassThrough();
    await pass.write("A");
    const next = pass.write("B");
    const last = pass.write("C");
    const end = pass.end();
    const again = pass.end();
    await turn();
    pass.close();
    await premature(move(next));
    await premature(move(last));
    await premature(move(end));
    await premature(move(again));

    const gate = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const held = gate.clone();
    const stage = new Transform(move((data: owned<uint8[]>): Task<uint8[]> => delayed(held.clone(), move(data))));
    const entered = once(gate.value, "entered");
    const current = stage.write("Z");
    await move(entered);
    if (gate.value.listenerCount("release") !== 1) throw new Error("inactive transform");
    stage.close();
    gate.value.emit("release", "");
    await premature(move(current));
}

export async function main(): Task<void> {
    const buffered = new PassThrough();
    for (let i: uint32 = 0; i < 8; i += 1) await buffered.write("012");
    await buffered.end();
    for (let i: uint32 = 0; i < 8; i += 1) {
        const item = await buffered.read();
        if (item === null || item.len() !== 3 || item[1] !== 49) throw new Error("buffered chunks");
    }
    if ((await buffered.read()) !== null) throw new Error("buffer EOF");
    buffered.close();
    try { await buffered.end(); throw new Error("end after completed close"); }
    catch (error) { if (!error.message.startsWith("ERR_STREAM_DESTROYED:")) throw move(error); }
    const before = getDefaultHighWaterMark(false);
    try {
        setDefaultHighWaterMark(false, 1);
        await backpressure();
        await closeWaiting();
    } finally {
        setDefaultHighWaterMark(false, before);
    }
    stdout().write("pressure ok\n");
}
