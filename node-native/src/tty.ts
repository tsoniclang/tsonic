import { isTerminal } from "./process/native";

export { WindowSize } from "./process/streams";

export function isatty(fd: int32): boolean {
    return isTerminal(fd);
}
