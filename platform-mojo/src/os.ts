import { CompilationTarget } from "std.sys.info";

export function targetArchitecture(): string {
    return CompilationTarget.is_x86() ? "x86_64" : "aarch64";
}
