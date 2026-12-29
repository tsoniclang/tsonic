import { Map } from "../collections";
import { isEmpty } from "../text";
import { type Account, accountDetails as lookup, type CpuSample, type Interfaces } from "platform:os";
import { nativeCpus, networkSnapshot as interfaces } from "../os/host";
import { identityNumber } from "platform:process";
import { linux } from "platform:system/host";
import { clockTicks } from "./auxiliary";
import { kernelText } from "./files";
import { cpuSnapshot as processors } from "./cpu";

export function account(number: uint32): Account {
    const value = lookup(number);
    if (value.uid !== int64(number) || value.username.isEmpty()) {
        throw new Error("Invalid system account");
    }
    return move(value);
}

export function accountDetails(): Account {
    return account(identityNumber(true, true));
}

export function cpuSnapshot(): CpuSample[] {
    if (linux()) {
        return processors(kernelText("/proc/cpuinfo"), kernelText("/proc/stat"), clockTicks());
    }
    const data = nativeCpus();
    for (const cpu of data) {
        for (const ms of cpu.times) {
            if (!(ms >= 0.0 && ms < 1.0 / 0.0)) {
                throw new Error("Invalid processor time");
            }
        }
    }
    return move(data);
}

export function networkSnapshot(): Interfaces {
    const page = interfaces();
    let seen = new Map<string, boolean>();
    for (const name of page.names) {
        if (name.isEmpty() || seen.get(name) !== null) {
            throw new Error("Invalid network interface name");
        }
        seen.set(name, true);
    }
    for (const row of page.rows) {
        if (row.owner >= page.names.len()) {
            throw new Error("Invalid network interface owner");
        }
        if (row.family !== 4 && row.family !== 6) {
            throw new Error("Invalid network address family");
        }
        if (row.family === 4 && row.scope !== null) {
            throw new Error("IPv4 address with IPv6 scope");
        }
    }
    return move(page);
}
