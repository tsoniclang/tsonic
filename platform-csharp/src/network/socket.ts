import { IPAddress, IPEndPoint, SocketAddress } from "System.Net";
import { SocketFlags, SocketException, SocketOptionLevel, SocketOptionName } from "System.Net.Sockets";
import { AddressFamily, ProtocolType, Socket, SocketShutdown, SocketType } from "System.Net.Sockets";
import { Convert } from "System";
import { Address, Option, Packet } from "./types";
import { addressOf, endpoint } from "./address";
import { applyOption } from "./options";
import { Endpoint } from "../io";

function familyOf(family: int32): AddressFamily {
    if (family === 4) return AddressFamily.InterNetwork();
    if (family === 6) return AddressFamily.InterNetworkV6();
    if (family === 0) return AddressFamily.Unix();
    throw new Error("EAFNOSUPPORT: Unsupported address family");
}

function publish(value: Socket): Endpoint {
    try {
        value.Blocking(false);
        return new Endpoint(value);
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
    port.socket().Bind(endpoint(address));
}

export function listen(port: Endpoint, backlog: int32): void {
    port.socket().Listen(backlog);
}

export function connect(port: Endpoint, address: Address): boolean {
    port.socket().Connect(endpoint(address));
    return true;
}

export function finishConnect(port: Endpoint): void {
    const value = port.socket().GetSocketOption(SocketOptionLevel.Socket(), SocketOptionName.Error());
    const code = Convert.ToInt32(value);
    if (code !== 0) throw new SocketException(code);
}

export function datagramPeer(port: Endpoint, address: Address | null): void {
    const value = port.socket();
    if (address === null) value.Disconnect(true);
    else value.Connect(endpoint(address));
}

export function name(port: Endpoint, peer: boolean): Address {
    const value = port.socket();
    const selected = peer ? value.RemoteEndPoint() : value.LocalEndPoint();
    if (selected === null) throw new Error("ENOTCONN: Socket address unavailable");
    return addressOf(selected);
}

export function halfClose(port: Endpoint): void {
    port.socket().Shutdown(SocketShutdown.Send());
}

export function setOption(port: Endpoint, request: Option): void {
    applyOption(port.socket(), request);
}

export function bufferSize(port: Endpoint, sending: boolean): uint32 {
    const value = port.socket();
    return uint32(sending ? value.SendBufferSize() : value.ReceiveBufferSize());
}

export function accept(port: Endpoint): Endpoint | null {
    return publish(port.socket().Accept());
}

export function receive(port: Endpoint): Packet | null {
    const value = port.socket();
    const family = value.AddressFamily();
    const from = new SocketAddress(family);
    const host = family === AddressFamily.InterNetworkV6() ? IPAddress.IPv6Any() : IPAddress.Any();
    let bytes: uint8[] = [];
    bytes.resize(65535, 0);
    const length = value.ReceiveFrom(bytes, SocketFlags.None(), from);
    bytes.resize(uint32(length), 0);
    const sender = new IPEndPoint(host, 0).Create(from);
    return new Packet(addressOf(sender), move(bytes));
}

export function send(port: Endpoint, data: Slice<uint8>, destination: Address | null): boolean {
    const value = port.socket();
    const flags = SocketFlags.None();
    const sent = destination === null ? value.Send(data, flags) : value.SendTo(data, flags, endpoint(destination));
    if (uint32(sent) !== data.count) throw new Error("EMSGSIZE: Incomplete datagram send");
    return true;
}
