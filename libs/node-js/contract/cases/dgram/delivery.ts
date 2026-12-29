import { startsWith } from "common:text";
import { Rc } from "common:rc";
import { createSocket, RemoteInfo } from "node:dgram";
import { EventEmitter, once } from "node:events";
import { stdout } from "node:process";

function reject(data: owned<uint8[]>, info: owned<RemoteInfo>): Task<void> {
    if (data.len() !== 1 || data[0] !== 65 || info.port === 0) throw new Error("payload");
    throw new Error("delivery rejected");
}

export async function main(): Task<void> {
    const target = createSocket("udp4", reject);
    const sender = createSocket("udp4");
    const events = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const post = events.clone();
    const task = once(events.value, "failed");
    target.onError(move((error: Error): void => { post.value.emit("failed", error.message); }));
    await target.bind(0, "127.0.0.1");
    const port = target.address().port;
    await sender.bind(0);
    if (sender.address().port === 0) throw new Error("implicit host");
    if ((await sender.sendText("A", port)) !== 1) throw new Error("count");
    if ((await move(task)) !== "delivery rejected") throw new Error("error propagation");
    const inUse = createSocket("udp4");
    try {
        await inUse.bind(port, "127.0.0.1");
        throw new Error("double bind");
    } catch (error) {
        if (!error.message.startsWith("EADDRINUSE:")) throw move(error);
    }
    await inUse.bind(0, "127.0.0.1");
    await inUse.close();

    let large: uint8[] = [];
    large.resize(65536, uint8(0));
    try { await sender.send(move(large), port); throw new Error("oversize datagram"); }
    catch (error) { if (!error.message.startsWith("EMSGSIZE:")) throw move(error); }
    await sender.close();
    await target.close();
    stdout().write("delivery ok\n");
}
