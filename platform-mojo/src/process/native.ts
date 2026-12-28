import { slot } from "../loop";
import { terminal as hostTerminal, terminalState, updateRawMode, type Terminal, type TerminalState } from "service:process/native";
export type { Terminal } from "service:process/native";

declare function isatty(fd: int64): boolean;

export function terminal(fd: int32): Terminal | null {
    if (fd < 0 || !isatty(int64(fd))) return null;
    return hostTerminal(fd);
}

export function rawMode(enabled: boolean | null): boolean {
    const state = slot<TerminalState>(terminalState);
    return updateRawMode(state.value, enabled);
}
