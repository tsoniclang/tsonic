import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { createSocket, RemoteInfo } from "node:dgram";
import { setTimeout } from "node:timers/promises";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const received = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const done = received.clone();
    const listener = move(async (data: owned<uint8[]>, info: owned<RemoteInfo>): Task<void> => {
        if (info.size !== 2 || info.port === 0 || info.address !== "127.0.0.1") throw new Error("address");
        if (data.len() !== 2 || data[0] !== 111 || data[1] !== 107) throw new Error("payload");
        done.value.store(done.value.load() + 1);
    });
    const receiver = createSocket("udp4", move(listener));
    const sender = createSocket("udp4");
    await receiver.bind(0, "127.0.0.1");
    const port = receiver.address().port;
    const count = await sender.sendText("ok", port, "127.0.0.1");
    if (count !== 2 || sender.address().port === 0) throw new Error("unbound send");
    await sender.connect(port, "127.0.0.1");
    const peer = sender.remoteAddress();
    if (peer === null || peer.port !== port) throw new Error("peer");
    const bytes: uint8[] = [111, 107];
    const sent = await sender.send(move(bytes));
    if (sent !== 2) throw new Error("bytes");
    sender.disconnect();
    await sender.close();
    let attempts: uint32 = 0;
    while (received.value.load() < 2 && attempts < 100) {
        await setTimeout(10);
        attempts += 1;
    }
    await receiver.close();
    if (!receiver.isClosed() || received.value.load() !== 2) throw new Error("datagrams");
    stdout().write("received\n");
}
