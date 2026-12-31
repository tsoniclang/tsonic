import { channel, sendAsync, receiveAsync } from "common:threads";

export async function main(): Task<void> {
    const c = channel<uint32 | null>(1);
    await sendAsync<uint32 | null>(c.sender, null);
    const held = sendAsync<uint32 | null>(c.sender, 8);
    const first = await receiveAsync(c.receiver);
    if (first === null || first.value !== null) {
        throw new Error("Null payload");
    }
    await move(held);
    c.sender.close();
    const second = await receiveAsync(c.receiver);
    if (second === null || second.value === null || second.value !== 8) {
        throw new Error("Drain");
    }
    if ((await receiveAsync(c.receiver)) !== null) {
        throw new Error("Closed");
    }
    c.receiver.close();
}
