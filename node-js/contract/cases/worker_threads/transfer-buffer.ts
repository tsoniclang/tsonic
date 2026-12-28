import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { byteCount, toBytes } from "common:text";
import { MessageChannel, MessagePort } from "node:worker_threads";
import { EventEmitter, once } from "node:events";
import { setImmediate } from "node:timers/promises";

function large(): uint8[] {
    let block = "x";
    while (block.byteCount() < 4194304) block += block;
    return block.toBytes();
}

function checkData(data: owned<string | uint8[]>, size: uint32): void {
    if (is<string>(data) || data.len() !== size) throw new Error("transferred payload length");
    for (const byte of data) if (byte !== 120) throw new Error("transferred payload content");
}

async function handoff(
    target: owned<Rc<MessageChannel>>, mode: string
): Task<Rc<MessagePort>> {
    const carrier = new Rc<MessageChannel>(new MessageChannel());
    const signal = new Rc<EventEmitter<Rc<MessagePort>>>(new EventEmitter<Rc<MessagePort>>());
    const ready = once(signal.value, "port");
    const sent = signal.clone();
    const transfer = carrier.value.port2.onMessage(move((tag: owned<string | uint8[]>, ports: owned<MessagePort[]>): void => {
        if (!is<string>(tag) || tag !== "handoff" || ports.len() !== 1) throw new Error("bad transfer");
        let list = move(ports);
        const endpoint = new Rc<MessagePort>(list.remove(0));
        sent.value.emit("port", endpoint);
    }));
    carrier.value.port2.start();
    if (mode === "dispatch") {
        const current = target.downgrade();
        const sender = carrier.clone();
        target.value.port1.onMessage(move((tag: owned<string | uint8[]>, ports: owned<MessagePort[]>): void => {
            if (!is<string>(tag) || tag !== "current") throw new Error("wrong current frame");
            const active = current.upgrade();
            if (active === null) throw new Error("sender missing");
            sender.value.port1.postMessage("handoff", active.value.port1);
        }));
        target.value.port1.start();
    } else {
        if (mode === "partial" || mode === "nested") {
            // Watch for a close without starting delivery of message events on Node.
            target.value.port1.onClose((): void => {});
            await setImmediate();
        }
        carrier.value.port1.postMessage("handoff", target.value.port1);
    }
    const received = await move(ready);
    if (!target.value.port1.isClosed()) throw new Error("old owner still active");
    transfer.close();
    carrier.value.port1.close();
    carrier.value.port2.close();
    return move(received);
}

async function ordered(port: owned<Rc<MessagePort>>, size: uint32, nested: boolean): Task<void> {
    const signal = new Rc<EventEmitter<boolean>>(new EventEmitter<boolean>());
    const done = once(signal.value, "done");
    const complete = signal.clone();
    const count = new Rc<Atomic<int32>>(new Atomic<int32>(0));
    const next = count.clone();
    const sub = port.value.onMessage(move((data: owned<string | uint8[]>, ports: owned<MessagePort[]>): void => {
        const index = next.value.load();
        next.value.store(index + 1);
        if (index === 0) {
            checkData(move(data), size);
            if (ports.len() !== uint32(nested ? 1 : 0)) throw new Error("nested descriptor count");
            if (nested) {
                ports[0].postMessage("nested");
                ports[0].close();
            }
        } else {
            if (index !== 1 || !is<string>(data) || data !== "last" || ports.len() !== 0) throw new Error("queued order");
            complete.value.emit("done", true);
        }
    }));
    port.value.start();
    if (!await move(done) || count.value.load() !== 2) throw new Error("wrong count");
    sub.close();
    port.value.close();
}

async function input(mode: string): Task<void> {
    const target = new Rc<MessageChannel>(new MessageChannel());
    const nested = new MessageChannel();
    const signal = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const sent = signal.clone();
    const accepted = once(signal.value, "ack");
    const ack = nested.port2.onMessage(move((tag: owned<string | uint8[]>, ports: owned<MessagePort[]>): void => {
        if (!is<string>(tag)) throw new Error("nested tag");
        sent.value.emit("ack", tag);
    }));
    nested.port2.start();
    if (mode === "dispatch") target.value.port2.postMessage("current");
    const big = mode === "partial" || mode === "nested";
    if (mode === "nested") target.value.port2.postMessage(large(), nested.port1);
    else if (big) target.value.port2.postMessage(large());
    else target.value.port2.postMessage("x".toBytes());
    target.value.port2.postMessage("last");
    const receiver = await handoff(target.clone(), mode);
    await ordered(move(receiver), big ? 4194304 : 1, mode === "nested");
    if (mode !== "nested") nested.port1.postMessage("nested");
    if (await move(accepted) !== "nested") throw new Error("nested acknowledgement");
    ack.close();
    nested.port1.close();
    nested.port2.close();
    target.value.port2.close();
}

async function output(): Task<void> {
    const target = new Rc<MessageChannel>(new MessageChannel());
    target.value.port1.postMessage(large());
    const receiver = await handoff(target.clone(), "output");
    receiver.value.postMessage("last");
    // The first reader starts only after the receiving owner has posted.
    const pair = move(target);
    const signal = new Rc<EventEmitter<boolean>>(new EventEmitter<boolean>());
    const done = once(signal.value, "done");
    const complete = signal.clone();
    const index = new Rc<Atomic<int32>>(new Atomic<int32>(0));
    const sub = pair.value.port2.onMessage(move((data: owned<string | uint8[]>, ports: owned<MessagePort[]>): void => {
        if (index.value.load() === 0) checkData(move(data), 4194304);
        else {
            if (index.value.load() !== 1 || !is<string>(data) || data !== "last") throw new Error("output order");
            complete.value.emit("done", true);
        }
        index.value.store(index.value.load() + 1);
    }));
    pair.value.port2.start();
    if (!await move(done)) throw new Error("missing output");
    sub.close();
    pair.value.port2.close();
    receiver.value.close();
}

export async function main(): Task<void> {
    await input("complete");
    await input("dispatch");
    await input("partial");
    await input("nested");
    await output();
}
