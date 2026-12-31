import { linux } from "platform:system/host";
import { capacity, type Capacity } from "platform:bridge/queries";
import { resolveHost } from "platform:bridge/address";
import { describe, restore } from "platform:bridge/values";
import { bind, name } from "platform:bridge/socket";
import { reuse } from "platform:bridge/options";
import { open } from "platform:network/socket";
import { close } from "platform:bridge/io";
import { adoptParent } from "platform:bridge/transfer";

function checkCapacity(): void {
    if (linux()) {
        try {
            capacity();
        } catch (error) {
            if (error.message !== "Darwin system query required") {
                throw move(error);
            }
            return;
        }
        throw new Error("Darwin capacity on Linux");
    }
    const memory = capacity();
    if (!is<Capacity>(memory) || memory.bytes <= 0) {
        throw new Error("physical memory");
    }
}

export function main(): void {
    checkCapacity();
    if (adoptParent(0, -1) !== null) {
        throw new Error("invalid parent");
    }
    const addresses = resolveHost("127.0.0.1", 0, 4, true, 0);
    if (addresses.len() === 0) {
        throw new Error("numeric lookup");
    }
    const local = describe(restore(addresses[0]));
    if (local.family !== 4 || local.text !== "127.0.0.1" || local.scope !== 0 || local.port !== 0) {
        throw new Error("address round trip");
    }
    const socket = open(4, true);
    try {
        reuse(socket, false);
        bind(socket, local);
        const address = name(socket, false);
        if (address.port === 0 || address.text !== local.text) {
            throw new Error("bound endpoint");
        }
    } finally {
        close(socket);
    }
}
