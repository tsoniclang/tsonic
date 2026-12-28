export interface Hash {
    update(data: Uint8Array): Hash;
    copy(): Hash;
    digest(): Uint8Array;
}

export function createHash(algorithm: string): Hash;
