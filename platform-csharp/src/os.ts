import { Environment } from "System";
import { Architecture, RuntimeInformation } from "System.Runtime.InteropServices";
import { linux } from "./system/host";

export function targetArchitecture(): string {
    return RuntimeInformation.ProcessArchitecture() === Architecture.Arm64() ? "arm64" : "x64";
}

export function kernelMachine(): string {
    if (RuntimeInformation.OSArchitecture() === Architecture.Arm64()) return linux() ? "aarch64" : "arm64";
    return "x86_64";
}

export function systemName(): string {
    return linux() ? "Linux" : "Darwin";
}

export function processors(): uint32 {
    return uint32(Environment.ProcessorCount());
}

export function machineName(): string {
    return Environment.MachineName();
}

export function systemUptime(): float64 {
    return float64(Environment.TickCount64()) / 1000.0;
}
