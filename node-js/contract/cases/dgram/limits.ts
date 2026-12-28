import { startsWith } from "common:text";
import { Rc } from "common:rc";
import { Buffer } from "node:buffer";
import { createSocket, RemoteInfo, Socket } from "node:dgram";
import { EventEmitter, once } from "node:events";
import { platform, stdout } from "node:process";

async function roundTrip(sender: Socket, events: EventEmitter<uint32>, size: uint32): Task<void> {
    const arrived = once(events, "packet");
    const sent = await sender.send(Buffer.alloc(size, 89));
    const received = await move(arrived);
    if (sent !== size || received !== size) throw new Error("datagram changed");
}

async function check(family: string, host: string, limit: uint32): Task<void> {
    const receiver = createSocket(family);
    const sender = createSocket(family);
    await receiver.bind(0, host);
    await sender.connect(receiver.address().port, host);
    const port = sender.address().port;
    const events = new Rc<EventEmitter<uint32>>(new EventEmitter<uint32>());
    const post = events.clone();
    const address = host.clone();
    const expected = family === "udp4" ? "IPv4" : "IPv6";
    receiver.onMessage(move(async (data: owned<uint8[]>, info: owned<RemoteInfo>): Task<void> => {
        const senderMatches = info.port === port && info.address === address && info.family === expected;
        const size = data.len();
        const valid = size === 0 || data[0] === 89 && data[size - 1] === 89;
        post.value.emit("packet", senderMatches && valid && info.size === size ? size : 99999);
    }));
    await roundTrip(sender, events.value, 0);
    if (family === "udp6" && limit > 65508) await roundTrip(sender, events.value, 65508);
    await roundTrip(sender, events.value, limit);
    try {
        await sender.send(Buffer.alloc(limit + 1, 89));
        throw new Error("oversize packet accepted");
    } catch (error) {
        if (!error.message.startsWith("EMSGSIZE:")) throw move(error);
    }
    await roundTrip(sender, events.value, 1);
    await sender.close();
    await receiver.close();
}

export async function main(): Task<void> {
    const darwin = platform() === "darwin";
    await check("udp4", "127.0.0.1", darwin ? 9216 : 65507);
    await check("udp6", "::1", darwin ? 9216 : 65527);
    stdout().write("udp limits ok\n");
}
