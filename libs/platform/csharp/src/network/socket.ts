import { attr, native } from "lang:attributes";
import { unsafe } from "lang:unsafe";
import { SocketCalls } from "../native/SocketCalls.cs";
import { SocketAddress } from "System.Net";
import { SocketFlags, SocketOptionLevel, SocketOptionName } from "System.Net.Sockets";
import { AddressFamily, ProtocolType, Socket, SocketShutdown, SocketType } from "System.Net.Sockets";
import { Convert } from "System";
import { Address, Option, Packet } from "./types";
import { addressOf, endpoint, unpack } from "./address";
import { applyOption } from "./options";
import { Endpoint, adopt, socket } from "../io";

attr(
    native({
        binds: SocketCalls.ThrowSocketError,
        thread: "any",
        requires: "nothing",
        fails: true,
        ends: false,
        reenters: false,
    }),
);
declare function throwSocketError(code: int32): never;

function familyOf(family: int32): AddressFamily {
    if (family === 4) {
        return AddressFamily.InterNetwork;
    }
    if (family === 6) {
        return AddressFamily.InterNetworkV6;
    }
    if (family === 0) {
        return AddressFamily.Unix;
    }
    throw new Error("EAFNOSUPPORT: Unsupported address family");
}

function publish(value: Socket): Endpoint {
    try {
        value.Blocking(false);
        return adopt(value);
    } catch (error) {
        value.Dispose();
        throw move(error);
    }
}

export function open(family: int32, datagram: boolean): Endpoint {
    const kind = datagram ? SocketType.Dgram : SocketType.Stream;
    const protocol = family === 0 ? ProtocolType.Unspecified : datagram ? ProtocolType.Udp : ProtocolType.Tcp;
    return publish(new Socket(familyOf(family), kind, protocol));
}

export function bind(port: Endpoint, address: Address): void {
    const lease = port.acquire();
    socket(lease).Bind(endpoint(address));
}

export function listen(port: Endpoint, backlog: int32): void {
    const lease = port.acquire();
    socket(lease).Listen(backlog);
}

export function connect(port: Endpoint, address: Address): boolean {
    const lease = port.acquire();
    socket(lease).Connect(endpoint(address));
    return true;
}

export function finishConnect(port: Endpoint): void {
    const lease = port.acquire();
    const value = socket(lease).GetSocketOption(SocketOptionLevel.Socket, SocketOptionName.Error);
    const code = Convert.ToInt32(value);
    if (code !== 0) {
        throwSocketError(code);
    }
}

export function datagramPeer(port: Endpoint, address: Address | null): void {
    const lease = port.acquire();
    const value = socket(lease);
    if (address === null) {
        value.Disconnect(true);
    } else {
        value.Connect(endpoint(address));
    }
}

export function name(port: Endpoint, peer: boolean): Address {
    const lease = port.acquire();
    const value = socket(lease);
    const selected = peer ? value.RemoteEndPoint() : value.LocalEndPoint();
    if (selected === null) {
        throw new Error("ENOTCONN: Socket address unavailable");
    }
    return addressOf(selected);
}

export function halfClose(port: Endpoint): void {
    const lease = port.acquire();
    socket(lease).Shutdown(SocketShutdown.Send);
}

export function setOption(port: Endpoint, request: Option): void {
    const lease = port.acquire();
    applyOption(socket(lease), request);
}

export function bufferSize(port: Endpoint, sending: boolean): uint32 {
    const lease = port.acquire();
    const value = socket(lease);
    return uint32(sending ? value.SendBufferSize() : value.ReceiveBufferSize());
}

export function accept(port: Endpoint): Endpoint | null {
    const lease = port.acquire();
    return publish(socket(lease).Accept());
}

export function receive(port: Endpoint, data: mut<Slice<uint8>>): Packet | null {
    const lease = port.acquire();
    const value = socket(lease);
    const family = value.AddressFamily();
    const from = new SocketAddress(family, SocketAddress.GetMaximumAddressSize(family));
    const capacity: uint32 = data.len() > 65535 ? 65535 : data.len();
    // Only this call writes the bounded receive slice. The lease covers the call.
    const length = unsafe(() => value.ReceiveFrom(data.slice(0, capacity), SocketFlags.None, from));
    return new Packet(unpack(from), uint32(length));
}

export function send(port: Endpoint, data: Slice<uint8>, destination: Address | null): boolean {
    const lease = port.acquire();
    const value = socket(lease);
    const flags = SocketFlags.None;
    // Both calls synchronously read the slice without retaining it.
    const sent =
        destination === null
            ? unsafe(() => value.Send(data, flags))
            : unsafe(() => value.SendTo(data, flags, endpoint(destination)));
    if (uint32(sent) !== data.len()) {
        throw new Error("EMSGSIZE: Incomplete datagram send");
    }
    return true;
}
