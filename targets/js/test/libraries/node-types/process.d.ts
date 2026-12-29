declare class Output { write(data: string): boolean }
export const stdout: Output;
export const stderr: Output;
export const argv: string[];
export const pid: number;
export const platform: string;
export function cwd(): string;
export function exit(code: number): never;
