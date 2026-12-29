import { channel, sendAsync, receiveAsync } from "common:threads";

// Refuse the indicated use. A send transfers the item. A second use of that moved owner is invalid.
export function main(): void {
    const pair = channel<uint32[]>(1);
    let value: uint32[] = [1];
    pair.sender.send(move(value));
    value.push(2);
}
