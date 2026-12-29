import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { MessageChannel, MessagePort, Worker, WorkerOptions, parentPort, isMainThread } from "node:worker_threads";
import { argv, stdout, hrtime } from "node:process";
import { EventEmitter, once } from "node:events";

function child(): void {
    if (argv()[2] === "unread") return;
    const port = parentPort();
    if (port === null) throw new Error("parent");
    const amount: int32 = argv()[2] === "reply" ? 100 : 1000;
    for (let i: int32 = 0; i < amount; i += 1) port.postMessage(`${i}`);
}

async function receive(action: string, expected: int32): Task<void> {
    let options = new WorkerOptions();
    options.argv = [action];
    const worker = new Rc<Worker>(new Worker(argv()[1], options));
    const peer = worker.downgrade();
    const answer = action === "reply";
    const signal = new Rc<EventEmitter<int32>>(new EventEmitter<int32>());
    const send = signal.clone();
    const done = once(signal.value, "exit");
    const count = new Rc<Atomic<int32>>(new Atomic<int32>(0));
    const reader = count.clone();
    const final = count.clone();
    const data = worker.value.onMessage(move((text: owned<string | uint8[]>, ports: owned<MessagePort[]>): void => {
        const index = reader.value.load();
        if (!is<string>(text) || text !== `${index}` || ports.len() !== 0) throw new Error("wrong order");
        if (answer) {
            const current = peer.upgrade();
            if (current === null) throw new Error("worker missing");
            current.value.postMessage("answer");
        }
        reader.value.store(index + 1);
    }));
    const errors = worker.value.onMessageError((error: Error): void => { throw new Error(error.message); });
    const end = worker.value.onExit(move((code: int32): void => {
        send.value.emit("exit", code === 0 ? final.value.load() : -1);
    }));
    if (expected > 0) {
        const until = hrtime() + 100000000;
        while (hrtime() < until) {}
    }
    const received = await move(done);
    if (received !== expected || count.value.load() !== expected) throw new Error("exit before message");
    data.close();
    errors.close();
    end.close();
}

async function channelReplies(): Task<void> {
    const channel = new Rc<MessageChannel>(new MessageChannel());
    const events = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const signal = events.clone();
    const done = once(events.value, "close");
    const count = new Rc<Atomic<int32>>(new Atomic<int32>(0));
    const reader = count.clone();
    const peer = channel.downgrade();
    for (let i: int32 = 0; i < 100; i += 1) channel.value.port2.postMessage(`${i}`);
    channel.value.port2.close();
    channel.value.port1.postMessage("before start");
    if (channel.value.port1.isClosed()) throw new Error("lost before start");
    const data = channel.value.port1.onMessage(move((text: owned<string | uint8[]>, ports: owned<MessagePort[]>): void => {
        const index = reader.value.load();
        if (!is<string>(text) || text !== `${index}` || ports.len() !== 0) throw new Error("channel order");
        const current = peer.upgrade();
        if (current === null) throw new Error("channel missing");
        current.value.port1.postMessage("answer");
        reader.value.store(index + 1);
    }));
    const end = channel.value.port1.onClose(move((): void => { signal.value.emit("close", "done"); }));
    await move(done);
    if (count.value.load() !== 100) throw new Error("channel closed early");
    data.close();
    end.close();
}

export async function main(): Task<void> {
    if (!isMainThread()) {
        child();
        return;
    }
    const channel = new MessageChannel();
    channel.port2.close();
    channel.port1.postMessage("after peer close");
    channel.port1.close();
    await receive("send", 1000);
    await receive("unread", 0);
    await receive("reply", 100);
    await channelReplies();
    stdout().write("1000 before exit, 100 worker and 100 channel replies\n");
}
