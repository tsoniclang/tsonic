import { start as alarm } from "platform:timer";

export function start(delay: uint32, referenced: boolean): Task<void> {
    return alarm(delay, referenced);
}
