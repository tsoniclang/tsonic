import { createServer, Server, ServerOptions } from "node:https";
import { readFileSync } from "node:fs";
import { stdout } from "node:process";

function need(ok: boolean, message: string): void {
    if (!ok) throw new Error(message);
}

function sameBytes(left: uint8[], right: uint8[]): boolean {
    if (left.count !== right.count) return false;
    let index: uint32 = 0;
    while (index < left.count) {
        if (left[index] !== right[index]) return false;
        index = index + 1;
    }
    return true;
}

function renew(server: Server, key: string, cert: string): void {
    let keys = server.getTicketKeys();
    keys[0] = keys[0] === 0 ? uint8(1) : uint8(0);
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
    let serverOptions = new ServerOptions(key, cert);
    const first = createServer(new ServerOptions(key, cert));
    const ticket = first.getTicketKeys();
    serverOptions.ticketKeys = [...ticket];
    const server = createServer(move(serverOptions));
    const transferred = server.getTicketKeys();
    if (ticket.count === 0 || transferred.count !== ticket.count) throw new Error("ticket length");
    for (let index: uint32 = 0; index < ticket.count; index += 1) {
        if (ticket[index] !== transferred[index]) throw new Error("lost ticket bytes");
    }
    renew(server, key, cert);
    const ticketKeys = server.getTicketKeys();
    need(ticketKeys.count > 0, "ticket count");
    try { server.setTicketKeys([1, 2]); throw new Error("short ticket"); }
    catch (error) {
        need(error.message.startsWith("ERR_INVALID_ARG_VALUE:"), "ticket error");
        need(error.message.find(`${ticketKeys.count}`) !== null, "ticket length in error");
    }
    need(sameBytes(ticketKeys, server.getTicketKeys()), "keys changed after refusal");
    server.setTicketKeys(ticketKeys);
    const ticketAgain = server.getTicketKeys();
    need(sameBytes(ticketKeys, ticketAgain), "ticket keys");

    stdout().write("tickets ok\n");
}
