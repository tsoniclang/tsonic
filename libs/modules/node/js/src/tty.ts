import { isatty as isTerminal } from "tty";

export { WindowSize } from "./process/streams";

export function isatty(fd: int32): boolean {
    return isTerminal(float64(fd));
}
