import { AsyncSequence } from "lang:sequences";
import { Readable, isDisturbed } from "node:stream";
import { text, bytes } from "node:stream/consumers";
import { stdout } from "node:process";

async function* fragments(): AsyncSequence<uint8[]> {
    const lead: uint8[] = [0x41, 0xe2];
    const empty: uint8[] = [];
    const rest: uint8[] = [0x82, 0xac];
    yield move(lead);
    yield move(empty);
    yield move(rest);
}

export async function main(): Task<void> {
    const reader = Readable.from(fragments());
    if (isDisturbed(reader)) throw new Error("new reader");
    const value = await text(copy(reader));
    if (!isDisturbed(reader)) throw new Error("disturbed");
    stdout().write(value + "\n");
    const all = await bytes(Readable.from("𝄞"));
    if (all.count !== 4 || all[0] !== 0xf0) throw new Error("encoding");
    const empty = await bytes(Readable.from(""));
    if (empty.count !== 0) throw new Error("empty data");
    stdout().write("bytes\n");
}
