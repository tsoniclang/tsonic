import { Environment } from "System";
import { Directory } from "System.IO";

export function workingFolder(): string { return Directory.GetCurrentDirectory(); }

export { adoptParent } from "../host/system/context";

export function environment(): string[] {
    const table = Environment.GetEnvironmentVariables();
    let entries = table.GetEnumerator();
    let values: string[] = [];
    values.reserve(uint32(table.Count()));
    while (entries.MoveNext()) {
        const key = entries.Key().ToString();
        const value = entries.Value();
        if (key === null || value === null) throw new Error("Invalid environment entry");
        const text = value.ToString();
        if (text === null) throw new Error("Invalid environment value");
        values.add(key + "=" + text);
    }
    return move(values);
}
