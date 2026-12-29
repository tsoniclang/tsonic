import { CpuUsage, MemoryUsage, ResourceUsage, WarningOptions, stdout } from "node:process";

export function main(): void {
    const cpu = new CpuUsage(3101, 3102);
    if (cpu.user !== 3101) throw new Error("CpuUsage.user mismatch");
    if (cpu.system !== 3102) throw new Error("CpuUsage.system mismatch");

    const memory = new MemoryUsage(2101, 2102, 2103, 2104, 2105);
    if (memory.rss !== 2101) throw new Error("MemoryUsage.rss mismatch");
    if (memory.heapTotal !== 2102) throw new Error("MemoryUsage.heapTotal mismatch");
    if (memory.heapUsed !== 2103) throw new Error("MemoryUsage.heapUsed mismatch");
    if (memory.external !== 2104) throw new Error("MemoryUsage.external mismatch");
    if (memory.arrayBuffers !== 2105) throw new Error("MemoryUsage.arrayBuffers mismatch");

    const usage = new ResourceUsage(
        1101, 1102, 1103, 1104,
        1105, 1106, 1107, 1108,
        1109, 1110, 1111, 1112,
        1113, 1114, 1115, 1116
    );
    if (usage.userCPUTime !== 1101) throw new Error("ResourceUsage.userCPUTime mismatch");
    if (usage.systemCPUTime !== 1102) throw new Error("ResourceUsage.systemCPUTime mismatch");
    if (usage.maxRSS !== 1103) throw new Error("ResourceUsage.maxRSS mismatch");
    if (usage.sharedMemorySize !== 1104) throw new Error("ResourceUsage.sharedMemorySize mismatch");
    if (usage.unsharedDataSize !== 1105) throw new Error("ResourceUsage.unsharedDataSize mismatch");
    if (usage.unsharedStackSize !== 1106) throw new Error("ResourceUsage.unsharedStackSize mismatch");
    if (usage.minorPageFault !== 1107) throw new Error("ResourceUsage.minorPageFault mismatch");
    if (usage.majorPageFault !== 1108) throw new Error("ResourceUsage.majorPageFault mismatch");
    if (usage.swappedOut !== 1109) throw new Error("ResourceUsage.swappedOut mismatch");
    if (usage.fsRead !== 1110) throw new Error("ResourceUsage.fsRead mismatch");
    if (usage.fsWrite !== 1111) throw new Error("ResourceUsage.fsWrite mismatch");
    if (usage.ipcSent !== 1112) throw new Error("ResourceUsage.ipcSent mismatch");
    if (usage.ipcReceived !== 1113) throw new Error("ResourceUsage.ipcReceived mismatch");
    if (usage.signalsCount !== 1114) throw new Error("ResourceUsage.signalsCount mismatch");
    if (usage.voluntaryContextSwitches !== 1115) throw new Error("ResourceUsage.voluntaryContextSwitches mismatch");
    if (usage.involuntaryContextSwitches !== 1116) throw new Error("ResourceUsage.involuntaryContextSwitches mismatch");

    let warning = new WarningOptions();
    if (warning.type !== null) throw new Error("WarningOptions.type default mismatch");
    if (warning.code !== null) throw new Error("WarningOptions.code default mismatch");
    if (warning.detail !== null) throw new Error("WarningOptions.detail default mismatch");
    warning.type = "TsonicTestWarning";
    warning.code = "TSONIC_VALUES_CODE";
    warning.detail = "WarningOptions field check";
    if ((warning.type ?? "") !== "TsonicTestWarning") throw new Error("WarningOptions.type mismatch");
    if ((warning.code ?? "") !== "TSONIC_VALUES_CODE") throw new Error("WarningOptions.code mismatch");
    if ((warning.detail ?? "") !== "WarningOptions field check") throw new Error("WarningOptions.detail mismatch");

    stdout().write("process-values-ok\n");
}
