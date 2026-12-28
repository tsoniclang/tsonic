import { current_dir, vars_os } from "std::env";

export function workingFolder(): string {
    const folder = current_dir();
    const path = folder.to_str();
    if (path === null) throw new Error("Working directory is not valid UTF-8");
    return path;
}

export function environment(): string[] {
    let entries: string[] = [];
    for (const pair of vars_os()) {
        const [key, value] = move(pair);
        const name = key.to_str();
        const text = value.to_str();
        if (name === null || text === null) throw new Error("Environment entry is not valid UTF-8");
        entries.add(name + "=" + text);
    }
    return move(entries);
}
