export function getCiphers(): string[];
export function getHashes(): string[];
export function hash(algorithm: string, data: string): string;
export function randomInt(min: number, max: number): number;
export function randomUUID(): string;
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean;
