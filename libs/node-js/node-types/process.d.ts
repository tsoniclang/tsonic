export const arch: string;
export const argv: string[];
export const execArgv: string[];
export const execPath: string;
export const pid: number;
export const platform: string;
export const ppid: number;
export const version: string;
export function abort(): never;
export function chdir(directory: string): void;
export function cwd(): string;
export function emitWarning(warning: string, type: string): void;
export function exit(code: number): never;
export function uptime(): number;
export interface HostMemoryUsageSnapshot {
    rss: number;
    heapTotal: number;
    heapUsed: number;
    external: number;
    arrayBuffers: number;
}
export interface HostResourceUsageSnapshot {
    userCPUTime: number;
    systemCPUTime: number;
    maxRSS: number;
    sharedMemorySize: number;
    unsharedDataSize: number;
    unsharedStackSize: number;
    minorPageFault: number;
    majorPageFault: number;
    swappedOut: number;
    fsRead: number;
    fsWrite: number;
    ipcSent: number;
    ipcReceived: number;
    signalsCount: number;
    voluntaryContextSwitches: number;
    involuntaryContextSwitches: number;
}
export interface HostCpuSnapshot {
    user: number;
    system: number;
}
export function memoryUsage(): HostMemoryUsageSnapshot;
export function resourceUsage(): HostResourceUsageSnapshot;
export function cpuUsage(previous?: HostCpuSnapshot): HostCpuSnapshot;
export function threadCpuUsage(previous?: HostCpuSnapshot): HostCpuSnapshot;
export function availableMemory(): number;
export function constrainedMemory(): number;
export function umask(): number;
export const release: { readonly name: string };
