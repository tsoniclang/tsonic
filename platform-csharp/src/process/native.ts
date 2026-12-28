import { terminalState, updateRawMode } from "service:process/native";
import type { TerminalState } from "service:process/native";
import { slot, executor } from "../loop";

export { terminal } from "service:process/native";
export type { Terminal } from "service:process/native";

export function rawMode(enabled: boolean | null): boolean {
    const state = slot<TerminalState>(executor, terminalState);
    return updateRawMode(state.value, enabled);
}
