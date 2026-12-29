import { isEmpty, startsWith } from "common:text";
import { constants, cpus, devNull, endianness, freemem, getPriority, loadavg, machine, networkInterfaces, release, setPriority, totalmem, type, uptime, userInfo, version } from "node:os";
import { stdout } from "node:process";

function requireValue(value: boolean): void {
    if (!value) throw new Error("Unexpected OS result");
}

export function main(): void {
    const cpu = cpus();
    if (cpu.len() > 0) requireValue(cpu[0].timesIdleMs >= 0.0);
    const nets = networkInterfaces();
    for (const net of nets) {
        requireValue(!net.name.isEmpty());
        for (const info of net.addresses) {
            requireValue(!info.address.isEmpty());
            requireValue(info.family === "IPv4" || info.family === "IPv6");
        }
    }
    const tables = constants();
    requireValue(tables.errno.containsKey("ENOENT"));
    requireValue(tables.signals.containsKey("SIGTERM"));
    requireValue(endianness() === "LE" || endianness() === "BE");
    requireValue(!devNull().isEmpty() && !machine().isEmpty() && !type().isEmpty());
    requireValue(!version().isEmpty() && !release().isEmpty());
    requireValue(loadavg().len() === 3 && uptime() >= 0.0);
    requireValue(freemem() >= 0 && totalmem() > 0);
    requireValue(!userInfo().homedir.isEmpty());
    const priority = getPriority();
    setPriority(priority);
    requireValue(getPriority() === priority);
    requireValue(priority >= -20 && priority <= 19);
    let denied = false;
    try { setPriority(20); }
    catch (error) { denied = error.message.startsWith("ERR_OUT_OF_RANGE:"); }
    requireValue(denied);
    denied = false;
    try { setPriority(0, -21); }
    catch (error) { denied = error.message.startsWith("ERR_OUT_OF_RANGE:"); }
    requireValue(denied && getPriority() === priority);
    stdout().write("os snapshots ok\n");
}
