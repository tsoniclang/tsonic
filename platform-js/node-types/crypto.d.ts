export interface Hash {
    update(data: Uint8Array): Hash;
    copy(): Hash;
    digest(): Uint8Array;
}

export function createHash(algorithm: string): Hash;
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean;
