export interface I { i(): void; } export interface J { j(): void; }
export function f<T extends I & J>(a: T): void {}