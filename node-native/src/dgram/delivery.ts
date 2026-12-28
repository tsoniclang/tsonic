import { Buffer } from "../buffer";
import { emitError, Listeners, dispatch, watchSource } from "../events/transport";
import {
    NativePacket, NativeSocket, packetAddress, packetData, socketClosed, socketDelay, socketReadable, socketReceive
} from "../network/socket";
import { info } from "../net/options";
import { Endpoint } from "./handles";
import { RemoteInfo } from "./state";

export function notify(list: Listeners<() => void>): void {
    for (const entry of list.snapshot()) {
        if (entry.value.id.load() !== 0) entry.value.handler();
    }
}

function deliverPacket(owner: Weak<Endpoint>, packet: NativePacket): void {
    const endpoint = owner.upgrade();
    if (endpoint === null || endpoint.value.closed.load()) return;
    const entries = endpoint.value.messages.snapshot();
    if (entries.count === 0) return;
    const source = info(packetAddress(packet));
    let received = packetData(packet);
    const size = received.count;
    for (let i: uint32 = 0; i < entries.count; i += 1) {
        if (entries[i].value.id.load() === 0) continue;
        const remote = new RemoteInfo(source.address, source.family, source.port, size);
        const errors = copy(endpoint.value.errors);
        try {
            const task = entries[i].value.handler(
                i + 1 === entries.count ? replace(received, []) : Buffer.from(received), move(remote));
            dispatch(move(task), move((error: Error): void => {
                emitError(errors, error);
            }));
        } catch (error) { emitError(endpoint.value.errors, error); }
    }
}

function report(owner: Weak<Endpoint>, error: Error): void {
    const endpoint = owner.upgrade();
    if (endpoint !== null) emitError(endpoint.value.errors, error);
}

async function receive(owner: owned<Weak<Endpoint>>, socket: NativeSocket): Task<void> {
    let count: uint32 = 0;
    while (!socketClosed(socket)) {
        try {
            const packet = socketReceive(socket);
            if (packet === null) {
                count = 0;
                await socketReadable(socket);
                continue;
            }
            deliverPacket(owner, packet);
        } catch (error) {
            if (socketClosed(socket)) return;
            if (!error.message.startsWith("ECONNREFUSED:")) throw move(error);
            report(owner, error);
        }
        count += 1;
        if (count === 32 && !socketClosed(socket)) {
            count = 0;
            await socketDelay(0);
        }
    }
}

export function receiving(endpoint: Shared<Endpoint>, socket: NativeSocket): void {
    const source = endpoint.weak();
    watchSource(dispatch(receive(copy(source), socket), move((error: Error): void => {
        report(source, error);
    })));
    notify(endpoint.value.listening);
}
