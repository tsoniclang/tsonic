import { Environment } from "System";
import { RuntimeInformation } from "System.Runtime.InteropServices";

export function targetArchitecture(): string {
    return RuntimeInformation.ProcessArchitecture().ToString().lower();
}

export function processors(): uint32 { return uint32(Environment.ProcessorCount()); }
