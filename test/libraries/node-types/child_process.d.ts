export interface SpawnSyncOptionsWithStringEncoding { encoding: string }
export interface SpawnSyncReturns { status: number | null; stdout: string; stderr: string }
export function spawnSync(command: string, args: string[], options: SpawnSyncOptionsWithStringEncoding): SpawnSyncReturns;
export function execFileSync(file: string, args?: string[]): Uint8Array | null;
export class ChildProcess { readonly pid: number | undefined }
export function spawn(command: string, args?: string[]): ChildProcess;
