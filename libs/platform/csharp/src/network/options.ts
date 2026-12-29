import { attr, native } from "lang:attributes";
import { unsafe } from "lang:unsafe";
import { SocketCalls } from "../native/SocketCalls.cs";
import { BitConverter, OperatingSystem } from "System";
import { IPAddress } from "System.Net";
import { NetworkInterface } from "System.Net.NetworkInformation";
import {
    AddressFamily,
    IPv6MulticastOption,
    LingerOption,
    MulticastOption,
    Socket,
    SocketOptionLevel,
    SocketOptionName,
} from "System.Net.Sockets";
import { ip } from "./address";
import {
    Address,
    Option,
    Reuse,
    IPv6Only,
    ResetOnClose,
    KeepAlive,
    BufferSize,
    TimeToLive,
    Broadcast,
    NoDelay,
    MulticastLoopback,
    Membership,
} from "./types";

attr(
    native({ binds: SocketCalls.SetIPv4Membership, thread: "any", requires: "nothing", fails: true, reenters: false }),
);
declare function setIPv4Membership(socket: Socket, option: SocketOptionName, value: MulticastOption): void;

attr(
    native({ binds: SocketCalls.SetIPv6Membership, thread: "any", requires: "nothing", fails: true, reenters: false }),
);
declare function setIPv6Membership(socket: Socket, option: SocketOptionName, value: IPv6MulticastOption): void;

function reuse(socket: Socket, port: boolean): void {
    // The managed ReuseAddress option combines two independent Unix flags.
    const mac = OperatingSystem.IsMacOS();
    const level: int32 = mac ? 0xffff : 1;
    const enabled = BitConverter.GetBytes(int32(1)).toList();
    // The synchronous operation reads exactly one host-endian int32.
    unsafe(() => socket.SetRawSocketOption(level, mac ? 4 : 2, enabled));
    if (port) {
        unsafe(() => socket.SetRawSocketOption(level, mac ? 0x200 : 15, enabled));
    }
}

function keepAlive(socket: Socket, value: KeepAlive): void {
    socket.SetSocketOption(SocketOptionLevel.Socket, SocketOptionName.KeepAlive, value.enabled);
    if (!value.enabled || value.milliseconds < 1000) {
        return;
    }
    const level = SocketOptionLevel.Tcp;
    socket.SetSocketOption(level, SocketOptionName.TcpKeepAliveTime, int32(value.milliseconds / 1000));
    socket.SetSocketOption(level, SocketOptionName.TcpKeepAliveInterval, int32(1));
    socket.SetSocketOption(level, SocketOptionName.TcpKeepAliveRetryCount, int32(10));
}

function sameAddress(left: IPAddress, right: IPAddress): boolean {
    const family = left.AddressFamily();
    if (family !== right.AddressFamily()) {
        return false;
    }
    if (family === AddressFamily.InterNetworkV6 && left.ScopeId() !== right.ScopeId()) {
        return false;
    }
    const a = left.GetAddressBytes();
    const b = right.GetAddressBytes();
    for (let i: int32 = 0; i < a.length(); i += 1) {
        if (a.get(i) !== b.get(i)) {
            return false;
        }
    }
    return true;
}

function ipv6Index(local: Address): int64 {
    if (local.scope !== 0) {
        return int64(local.scope);
    }
    if (local.text === "::") {
        return 0;
    }
    const address = ip(local);
    const interfaces = NetworkInterface.GetAllNetworkInterfaces();
    for (let i: int32 = 0; i < interfaces.length(); i += 1) {
        const props = interfaces.get(i).GetIPProperties();
        const entries = props.UnicastAddresses();
        for (let j: int32 = 0; j < entries.Count(); j += 1) {
            const candidate = entries.get(j).Address();
            if (!sameAddress(candidate, address)) {
                continue;
            }
            const v6 = props.GetIPv6Properties();
            if (v6 !== null) {
                return int64(v6.Index());
            }
        }
    }
    throw new Error("EADDRNOTAVAIL: No interface for the local address");
}

function membership(socket: Socket, request: Membership): void {
    const option = request.add ? SocketOptionName.AddMembership : SocketOptionName.DropMembership;
    const group = ip(request.group);
    const local = request.local;
    if (request.group.family === 4) {
        const address = local === null ? IPAddress.Any() : ip(local);
        const setting = new MulticastOption(group, address);
        setIPv4Membership(socket, option, setting);
    } else {
        const index = local === null ? group.ScopeId() : ipv6Index(local);
        const setting = new IPv6MulticastOption(group, index);
        setIPv6Membership(socket, option, setting);
    }
}

function size(socket: Socket, request: BufferSize): void {
    if (request.bytes > 2147483647) {
        throw new Error("EINVAL: Buffer size exceeds the system limit");
    }
    if (request.send) {
        socket.SendBufferSize(int32(request.bytes));
    } else {
        socket.ReceiveBufferSize(int32(request.bytes));
    }
}

function lifetime(socket: Socket, request: TimeToLive): void {
    if (request.multicast) {
        const ipv6 = socket.AddressFamily() === AddressFamily.InterNetworkV6;
        const level = ipv6 ? SocketOptionLevel.IPv6 : SocketOptionLevel.IP;
        socket.SetSocketOption(level, SocketOptionName.MulticastTimeToLive, int32(request.hops));
    } else {
        socket.Ttl(int16(request.hops));
    }
}

export function applyOption(socket: Socket, value: Option): void {
    if (is<Reuse>(value)) {
        reuse(socket, value.port);
    } else if (is<IPv6Only>(value)) {
        socket.DualMode(false);
    } else if (is<NoDelay>(value)) {
        socket.NoDelay(value.enabled);
    } else if (is<ResetOnClose>(value)) {
        socket.LingerState(new LingerOption(true, 0));
    } else if (is<KeepAlive>(value)) {
        keepAlive(socket, value);
    } else if (is<BufferSize>(value)) {
        size(socket, value);
    } else if (is<TimeToLive>(value)) {
        lifetime(socket, value);
    } else if (is<Broadcast>(value)) {
        socket.EnableBroadcast(value.enabled);
    } else if (is<MulticastLoopback>(value)) {
        socket.MulticastLoopback(value.enabled);
    } else if (is<Membership>(value)) {
        membership(socket, value);
    } else {
        throw new Error("EINVAL: Unsupported socket option");
    }
}
