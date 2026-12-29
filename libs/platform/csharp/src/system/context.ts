import { Environment } from "System";
import { Directory } from "System.IO";
import { SafeFileHandle } from "Microsoft.Win32.SafeHandles";
import { adoptParent as verifyParent } from "service:transfer";
import { Endpoint } from "../io";
import { adopt } from "../transfer";

export function workingFolder(): string {
    return Directory.GetCurrentDirectory();
}

export function adoptParent(parent: int32, fd: int32): Endpoint | null {
    const channel = verifyParent(parent, fd);
    if (channel === null) {
        return null;
    }
    return adopt(new SafeFileHandle(int64(channel), true));
}

export function environment(): string[] {
    const table = Environment.GetEnvironmentVariables();
    let entries = table.GetEnumerator();
    let values: string[] = [];
    values.reserve(uint32(table.Count()));
    while (entries.MoveNext()) {
        const key = entries.Key().asString();
        const value = entries.Value();
        if (key === null || value === null) {
            throw new Error("Invalid environment entry");
        }
        const text = value.asString();
        if (text === null) {
            throw new Error("Invalid environment value");
        }
        values.push(key + "=" + text);
    }
    return move(values);
}
