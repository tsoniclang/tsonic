import { createServer, Server, ServerOptions } from "node:tls";
import { readFileSync } from "node:fs";
import { stdout } from "node:process";

function checkTickets(server: Server, key: string, cert: string): void {
    const first = createServer(new ServerOptions(key, cert));
    const before = first.getTicketKeys();
    if (before.count === 0) throw new Error("ticket keys");
    server.setTicketKeys(before);
    const after = server.getTicketKeys();
    if (after.count !== before.count) throw new Error("ticket keys roundtrip");

    for (let i: uint32 = 0; i < before.count; i += 1) {
        if (before[i] !== after[i]) throw new Error("ticket key value changed");
    }
}

function renew(server: Server, key: string, cert: string): void {
    let keys = server.getTicketKeys();
    keys[0] = keys[0] === 0 ? uint8(1) : uint8(0);
    const original = server.getTicketKeys();
    if (original[0] === keys[0]) throw new Error("returned ticket keys share server storage");
    let replacement = new ServerOptions(key, cert);
    replacement.ticketKeys = [...keys];
    server.setSecureContext(replacement);
    const installed = server.getTicketKeys();
    if (installed.count !== keys.count) throw new Error("replacement size");
    for (let index: uint32 = 0; index < keys.count; index += 1) {
        if (keys[index] !== installed[index]) throw new Error("replacement keys");
    }
}

export function main(): void {
    const cert = readFileSync("loopback.crt", "utf8");
    const key = readFileSync("loopback.key", "utf8");
    const server = createServer(new ServerOptions(key, cert));
    checkTickets(server, key, cert);
    renew(server, key, cert);
    const empty = createServer(new ServerOptions());
    const previous = empty.getTicketKeys();
    const expected = previous.count;
    const small: uint8[] = [1, 2];
    try { empty.setTicketKeys(small); throw new Error("short ticket"); }
    catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:") || error.message.find(`${expected}`) === null) throw move(error);
    }
    const retained = empty.getTicketKeys();
    if (retained.count !== expected) throw new Error("keys changed after refusal");
    for (let index: uint32 = 0; index < expected; index += 1) {
        if (retained[index] !== previous[index]) throw new Error("keys changed after refusal");
    }
    let invalid = new ServerOptions();
    invalid.ticketKeys = move(small);
    try { createServer(move(invalid)); throw new Error("short ticket options"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error); }
    stdout().write("tickets ok\n");
}
