import { Directory } from "System.IO";

export function workingFolder(): string { return Directory.GetCurrentDirectory(); }
