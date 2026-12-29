import { startsWith } from "common:text";
import { hierarchy } from "./process/memory";

const unified = "2 1 0:1 /team /sys/mem\\040group rw - cgroup2 cgroup rw";
const legacy = "3 1 0:2 / /v1 rw - cgroup cgroup rw,memory";

function read(path: string, optional: boolean): string | null {
    if (path === "/sys/mem group/memory.max") {
        return "80\n";
    }
    if (path === "/sys/mem group/memory.high") {
        return "max";
    }
    if (path === "/sys/mem group/memory.current") {
        return "75";
    }
    if (path === "/sys/mem group/app:x/memory.high") {
        return "60";
    }
    if (path === "/sys/mem group/app:x/memory.current") {
        return "1";
    }
    if (path === "/v1/memory.limit_in_bytes") {
        return "9223372036854771712";
    }
    if (path === "/v1/user/memory.limit_in_bytes") {
        return "50";
    }
    if (path === "/v1/user/memory.usage_in_bytes") {
        return "51";
    }
    if (optional) {
        return null;
    }
    throw new Error("missing " + path);
}

function forbidden(path: string, optional: boolean): string | null {
    throw new Error("unexpected read " + path);
}

function malformed(path: string, optional: boolean): string | null {
    return "9223372036854775808";
}

function checks(): boolean {
    const groups = "0::/team/app:x\n2:cpu,memory:/user";
    if ((hierarchy(groups, unified, false, read) ?? -1) !== 60) {
        throw new Error("child cap");
    }
    if ((hierarchy(groups, unified, true, read) ?? -1) !== 5) {
        throw new Error("parent headroom");
    }
    if ((hierarchy(groups, legacy, true, read) ?? -1) !== 0) {
        throw new Error("over limit");
    }
    if ((hierarchy(groups, legacy + "\n" + unified, false, read) ?? -1) !== 50) {
        throw new Error("hybrid");
    }
    if (hierarchy("2:memory:/", legacy, true, read) !== null) {
        throw new Error("unlimited");
    }
    if (hierarchy("0::/teams", unified, true, forbidden) !== null) {
        throw new Error("partial component");
    }
    if (hierarchy("0::/team/../outside", unified, true, forbidden) !== null) {
        throw new Error("outside root");
    }
    try {
        hierarchy(groups, unified, false, malformed);
    } catch (error) {
        if (!error.message.startsWith("Invalid memory counter ")) {
            throw move(error);
        }
        return true;
    }
    throw new Error("overflow");
}

const checked = comptime(checks());

export function main(): void {
    if (!checked || !checks()) {
        throw new Error("memory controllers");
    }
}
