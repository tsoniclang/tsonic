import { OperatingSystem } from "System";

export function linux(): boolean {
    return OperatingSystem.IsLinux();
}
