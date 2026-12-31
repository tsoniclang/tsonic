import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { createSocket, RemoteInfo, Socket } from "node:dgram";
import { setTimeout } from "node:timers/promises";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const receiver = new Rc<Socket>(createSocket("udp4"));
    const link = receiver.downgrade();
    const stage = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const first = stage.clone();
    const second = stage.clone();
    const closed = stage.clone();

    const firstSub = receiver.value.onMessage(move(async (data: owned<uint8[]>, info: owned<RemoteInfo>): Task<void> => {
        const current = link.upgrade();
        if (current === null || data.len() !== 1 || data[0] !== 120 || first.value.load() !== 0) {
            first.value.store(99);
            return;
        }
        first.value.store(1);
        await current.value.close();
    }));
    const secondSub = receiver.value.onMessage(move(async (data: owned<uint8[]>, info: owned<RemoteInfo>): Task<void> => {
        const valid = data.len() === 1 && data[0] === 120 && second.value.load() === 1;
        second.value.store(valid ? uint32(2) : uint32(99));
    }));
    const closeSub = receiver.value.onClose(move((): void => {
        closed.value.store(closed.value.load() === 2 ? uint32(3) : uint32(99));
    }));

    await receiver.value.bind(0, "127.0.0.1");
    const port = receiver.value.address().port;
    const sender = createSocket("udp4");

    const sent = await sender.sendText("x", port, "127.0.0.1");
    if (sent !== 1) throw new Error("send");

    let attempts: uint32 = 0;
    while (stage.value.load() < 3 && attempts < 100) {
        await setTimeout(10);
        attempts += 1;
    }
    if (stage.value.load() !== 3 || !receiver.value.isClosed()) throw new Error("listener order");

    const again = await sender.sendText("x", port, "127.0.0.1");
    if (again !== 1) throw new Error("resend");
    await sender.close();
    await setTimeout(10);

    if (stage.value.load() !== 3) throw new Error("delivery after close");
    firstSub.close();
    secondSub.close();
    closeSub.close();
    stdout().write("datagram-close ok\n");
}
