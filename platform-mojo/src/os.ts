import { CompilationTarget, num_logical_cores } from "std.sys.info";

// The packaged command targets Linux x64 and macOS on Apple silicon.
export function targetArchitecture(): string { return CompilationTarget.is_x86() ? "x64" : "arm64"; }

export function processors(): uint32 { return uint32(num_logical_cores()); }
