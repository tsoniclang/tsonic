import { Address } from "../network/types";

export type AddressData = { family: int32, text: string, port: uint16, scope: uint32 };
export type PacketData = { source: AddressData, count: uint32 };

export function describe(address: Address): AddressData {
    return { family: address.family, text: address.text, port: address.port, scope: address.scope };
}

export function restore(data: AddressData): Address {
    return new Address(data.family, data.text, data.port, data.scope);
}

export function describePeer(address: Address | null): AddressData | null {
    return address === null ? null : describe(address);
}

export function restorePeer(data: AddressData | null): Address | null {
    return data === null ? null : restore(data);
}
