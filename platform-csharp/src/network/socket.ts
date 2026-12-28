import { IPAddress, IPEndPoint, SocketAddress } from "System.Net";
import { SocketFlags } from "System.Net.Sockets";
import { AddressFamily, ProtocolType, Socket, SocketShutdown, SocketType } from "System.Net.Sockets";
import { CancellationTokenSource } from "System.Threading";
import { Address, Option, Packet } from "./types";
import { addressOf, endpoint } from "./address";
import { applyOption } from "./options";
import type { Endpoint } from "../io";

function socket(port: Endpoint): Socket {
    if (!is<Socket>(port)) throw new Error("ENOTSOCK: Expected socket");
    return port;
}

function familyOf(family: int32): AddressFamily {
    if (family === 4) return AddressFamily.InterNetwork();
    if (family === 6) return AddressFamily.InterNetworkV6();
    if (family === 0) return AddressFamily.Unix();
    throw new Error("EAFNOSUPPORT: Unsupported address family");
}

function publish(value: Socket): Endpoint {
    try {
        value.Blocking(false);
        return value;
    } catch (error) {
        value.Dispose();
        throw move(error);
    }
}

export function open(family: int32, datagram: boolean): Endpoint {
    const kind = datagram ? SocketType.Dgram() : SocketType.Stream();
    const protocol = family === 0 ? ProtocolType.Unspecified() :
        (datagram ? ProtocolType.Udp() : ProtocolType.Tcp());
    return publish(new Socket(familyOf(family), kind, protocol));
}

export function bind(port: Endpoint, address: Address): void {
    socket(port).Bind(endpoint(address));
}

export function listen(port: Endpoint, backlog: int32): void {
    socket(port).Listen(backlog);
}

export async function connect(port: Endpoint, address: owned<Address>): Task<void> {
    const cancel = new CancellationTokenSource();
    let finished = false;
    try {
        await socket(port).ConnectAsync(endpoint(address), cancel.Token()).AsTask();
        finished = true;
    } finally {
        try {
            if (!finished) cancel.Cancel();
        } finally {
            cancel.Dispose();
        }
    }
}

export function datagramPeer(port: Endpoint, address: Address | null): void {
    const value = socket(port);
    if (address === null) value.Disconnect(true);
    else value.Connect(endpoint(address));
}

export function name(port: Endpoint, peer: boolean): Address {
    const value = socket(port);
    const selected = peer ? value.RemoteEndPoint() : value.LocalEndPoint();
    if (selected === null) throw new Error("ENOTCONN: Socket address unavailable");
    return addressOf(selected);
}

export function halfClose(port: Endpoint): void {
    socket(port).Shutdown(SocketShutdown.Send());
}

export function setOption(port: Endpoint, request: Option): void {
    applyOption(socket(port), request);
}

export function bufferSize(port: Endpoint, sending: boolean): uint32 {
    const value = socket(port);
    return uint32(sending ? value.SendBufferSize() : value.ReceiveBufferSize());
}

export function accept(port: Endpoint): Endpoint | null {
    return publish(socket(port).Accept());
}

export function receive(port: Endpoint): Packet | null {
    const value = socket(port);
    const family = value.AddressFamily();
    const from = new SocketAddress(family);
    const host = family === AddressFamily.InterNetworkV6() ? IPAddress.IPv6Any() : IPAddress.Any();
    const bytes: uint8[] = [];
    bytes.resize(65535, 0);
    const length = value.ReceiveFrom(bytes, SocketFlags.None(), from);
    bytes.resize(uint32(length), 0);
    const sender = new IPEndPoint(host, 0).Create(from);
    return new Packet(addressOf(sender), move(bytes));
}

export function send(port: Endpoint, data: Slice<uint8>, destination: Address | null): boolean {
    const value = socket(port);
    const flags = SocketFlags.None();
    const sent = destination === null ? value.Send(data, flags) : value.SendTo(data, flags, endpoint(destination));
    if (uint32(sent) !== data.count) throw new Error("EMSGSIZE: Incomplete datagram send");
    return true;
}
