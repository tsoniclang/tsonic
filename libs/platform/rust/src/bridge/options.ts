import { Endpoint } from "../io";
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
} from "../network/types";
import { setOption } from "../network/socket";
import { AddressData, restore, restorePeer } from "./values";
export type { AddressData } from "./values";

export function reuse(port: Endpoint, reusePort: boolean): void {
    setOption(port, new Reuse(reusePort));
}

export function ipv6Only(port: Endpoint): void {
    setOption(port, new IPv6Only());
}

export function resetOnClose(port: Endpoint): void {
    setOption(port, new ResetOnClose());
}

export function noDelay(port: Endpoint, enabled: boolean): void {
    setOption(port, new NoDelay(enabled));
}

export function keepAlive(port: Endpoint, enabled: boolean, milliseconds: uint32): void {
    setOption(port, new KeepAlive(enabled, milliseconds));
}

export function bufferSize(port: Endpoint, send: boolean, bytes: uint32): void {
    setOption(port, new BufferSize(send, bytes));
}

export function timeToLive(port: Endpoint, multicast: boolean, hops: uint32): void {
    setOption(port, new TimeToLive(multicast, hops));
}

export function broadcast(port: Endpoint, enabled: boolean): void {
    setOption(port, new Broadcast(enabled));
}

export function multicastLoopback(port: Endpoint, enabled: boolean): void {
    setOption(port, new MulticastLoopback(enabled));
}

export function membership(port: Endpoint, group: AddressData, local: AddressData | null, add: boolean): void {
    setOption(port, new Membership(restore(group), restorePeer(local), add));
}
