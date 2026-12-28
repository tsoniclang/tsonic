import { Environment } from "System";
import { Directory } from "System.IO";

export function workingFolder(): string {
    return Directory.GetCurrentDirectory();
}

export function variable(name: string): string | null {
    return Environment.GetEnvironmentVariable(name);
}
