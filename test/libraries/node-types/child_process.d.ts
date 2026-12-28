export interface SpawnSyncOptionsWithStringEncoding { encoding: string }
export interface SpawnSyncReturns<T> { status: number | null; stdout: T; stderr: T; error?: Error }
export function spawnSync(command: string, args: string[]): SpawnSyncReturns<Uint8Array>;
export function spawnSync(command: string, args: string[], options: SpawnSyncOptionsWithStringEncoding): SpawnSyncReturns<string>;
export function execFileSync(file: string, args?: string[]): Uint8Array | null;
export class ChildProcess { readonly pid: number | undefined }
export function spawn(command: string, args?: string[]): ChildProcess;
