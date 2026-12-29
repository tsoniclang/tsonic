import { open, name, bind, connect, datagramPeer, receive, send, setOption } from "./network/socket";
import { resolveHost, resolveService, scopeIndex } from "./network/address";
import {
    Reuse,
    IPv6Only,
    ResetOnClose,
    NoDelay,
    KeepAlive,
    BufferSize,
    TimeToLive,
    Broadcast,
    MulticastLoopback,
    Membership,
} from "./network/types";

function options(): void {
    const address = name(open(1, true), true);
    setOption(open(1, true), new Reuse(true));
    setOption(open(2, true), new IPv6Only());
    setOption(open(3, true), new ResetOnClose());
    setOption(open(4, true), new NoDelay(false));
    setOption(open(5, true), new KeepAlive(true, 900));
    setOption(open(6, true), new BufferSize(false, 65536));
    setOption(open(7, true), new TimeToLive(true, 12));
    setOption(open(8, true), new Broadcast(true));
    setOption(open(9, true), new MulticastLoopback(false));
    setOption(open(10, true), new Membership(address, null, true));
    setOption(open(11, true), new Membership(address, address, false));
}

export function check(): boolean {
    options();
    const answers = resolveHost("lo", 65535, 6, true, 8);
    if (answers.len() !== 2 || answers[1].family !== 4 || scopeIndex("lo") !== 7) {
        return false;
    }
    if (resolveHost("", 0, 6, true, 8).len() !== 0) {
        return false;
    }
    const reverse = resolveService(answers[0]);
    if (reverse[0] !== "lo" || reverse[1] !== "service") {
        return false;
    }
    const socket = open(6, true);
    bind(socket, answers[0]);
    if (!connect(socket, answers[0]) || name(socket, false).text !== "") {
        return false;
    }
    datagramPeer(socket, null);
    datagramPeer(socket, answers[0]);
    let data: uint8[] = [0];
    if (receive(open(0, true), data.slice(0)) !== null || data[0] !== 0) {
        return false;
    }
    const empty = receive(socket, data.slice(1));
    if (empty === null || empty.len() !== 0) {
        return false;
    }
    const packet = receive(socket, data.slice(0));
    if (packet === null || packet.count !== 1 || packet.source.scope !== 4294967295) {
        return false;
    }
    return send(socket, data.slice(0), packet.source) && send(socket, data.slice(1), null);
}
