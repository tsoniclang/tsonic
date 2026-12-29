import { channel } from "common:threads";
// JavaScript refuses the reached wait even when this input is ready.
export function main(): void {
    const jobs = channel<uint32>(1);
    jobs.sender.send(17);
    const item = jobs.receiver.receive();
    if (item === null || item.value !== 17) {
        throw new Error("blocking exchange");
    }
}
