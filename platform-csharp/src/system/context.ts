import { Directory } from "System.IO";

export function workingFolder(): string { return Directory.GetCurrentDirectory(); }

export { environment, adoptParent } from "../host/system/context";
