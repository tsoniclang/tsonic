import { channel } from "common:threads";
// Both operations are ready. Neither requires a wait, even on JavaScript.
export function main(): void {
    const jobs = channel<uint32>(1);
    jobs.sender.send(17);
    const item = jobs.receiver.receive();
    if (item === null || item.value !== 17) {
        throw new Error("blocking exchange");
    }
}
