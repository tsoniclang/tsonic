export const EOL: string;
export const devNull: string;
export function availableParallelism(): number;
export function cpus(): {
    model: string;
    speed: number;
    times: { user: number; nice: number; sys: number; idle: number; irq: number };
}[];
export function endianness(): string;
export function freemem(): number;
export function getPriority(pid?: number): number;
export function homedir(): string;
export function hostname(): string;
export function loadavg(): number[];
export function machine(): string;
export function release(): string;
export function setPriority(pidOrPriority: number, priority?: number): void;
export function tmpdir(): string;
export function totalmem(): number;
export function type(): string;
export function uptime(): number;
export function userInfo(): {
    username: string;
    uid: number;
    gid: number;
    shell: string | null;
    homedir: string;
};
export function version(): string;
