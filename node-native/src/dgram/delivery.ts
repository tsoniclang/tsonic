import { ConnectionRefused } from "common:failure";
import { hostFailure } from "common:host-failure";
import { Buffer } from "../buffer";
import { emitError, Listeners, dispatch } from "../events/transport";
import { Port, waitPort, receivePacket, Packet } from "common:network/socket";
import { delay } from "common:network/turns";
import { info } from "../net/options";
import { Endpoint } from "./handles";
import { RemoteInfo } from "./state";

export function notify(list: Listeners<() => void>): void {
    for (const entry of list.snapshot()) {
        if (entry.value.id.load() !== 0) entry.value.handler();
    }
}

function deliverPacket(owner: Weak<Endpoint>, packet: owned<Packet>): void {
    const endpoint = owner.upgrade();
    if (endpoint === null || endpoint.value.closed.load()) return;
    const entries = endpoint.value.messages.snapshot();
    if (entries.count === 0) return;
    const source = info(packet.source);
    let received = replace(packet.bytes, []);
    const size = received.count;
    for (let i: uint32 = 0; i < entries.count; i += 1) {
        if (endpoint.value.closed.load()) return;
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

function active(owner: Weak<Endpoint>, socket: Port): boolean {
    const endpoint = owner.upgrade();
    return endpoint !== null && !endpoint.value.closed.load() && socket.matches(endpoint.value.current());
}

async function receive(owner: owned<Weak<Endpoint>>, socket: Port): Task<void> {
    let count: uint32 = 0;
    while (active(owner, socket)) {
        try {
            const packet = receivePacket(socket);
            if (packet === null) {
                count = 0;
                await waitPort(socket, false);
                continue;
            }
            deliverPacket(owner, move(packet));
        } catch (error) {
            if (!active(owner, socket)) return;
            const detail = hostFailure(error);
            if (detail === null || !is<ConnectionRefused>(detail.kind)) throw move(error);
            report(owner, error);
        }
        count += 1;
        if (count === 32 && active(owner, socket)) {
            count = 0;
            await delay(0);
        }
    }
}

export function receiving(endpoint: Shared<Endpoint>, socket: Port): void {
    const source = endpoint.weak();
    dispatch(receive(copy(source), socket), move((error: Error): void => {
        report(source, error);
    }));
    notify(endpoint.value.listening);
}
