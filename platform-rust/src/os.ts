import { home_dir } from "std::env";
import { ARCH } from "std::env::consts";
import { available_parallelism } from "std::thread";

export function targetArchitecture(): string {
    if (ARCH === "x86_64") return "x64";
    if (ARCH === "aarch64") return "arm64";
    if (ARCH === "x86") return "ia32";
    if (ARCH === "powerpc") return "ppc";
    if (ARCH === "powerpc64") return "ppc64";
    return ARCH;
}

export function processors(): uint32 {
    try {
        const count = available_parallelism();
        return uint32(count.get());
    } catch {
        return 1;
    }
}

export function accountFolder(): string {
    const folder = home_dir();
    if (folder === null) throw new Error("No home directory for the current account");
    const text = folder.to_str();
    if (text === null) throw new Error("Home directory is not valid UTF-8");
    return text;
}
