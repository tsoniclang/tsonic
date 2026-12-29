import { Map } from "common:collections";
import { validateEnvironmentName, validateEnvironmentValue } from "common:process/context";

export type EnvironmentEntry = { name: string; value: string };

// Null means inherit. An empty map starts a process with an empty environment.
export function environmentSnapshot(env: Map<string, string> | null): EnvironmentEntry[] | null {
    if (env === null) {
        return null;
    }
    let entries: EnvironmentEntry[] = [];
    entries.reserve(env.len());
    for (const entry of env) {
        validateEnvironmentName(entry.key);
        validateEnvironmentValue(entry.value);
        entries.push({ name: entry.key, value: entry.value });
    }
    return move(entries);
}
