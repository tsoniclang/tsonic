export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean;

declare class Message {
    private constructor();
    update(data: Uint8Array): this;
    digest(): Uint8Array;
}
export declare class DerivedBuffer {
    private constructor();
    private readonly identity: never;
}

export function createHash(name: string): Message;
export function createHmac(name: string, key: Uint8Array): Message;
export function hkdfSync(
    name: string,
    key: Uint8Array,
    salt: Uint8Array,
    info: Uint8Array,
    length: number,
): DerivedBuffer;
export function pbkdf2Sync(
    password: Uint8Array,
    salt: Uint8Array,
    iterations: number,
    length: number,
    name: string,
): Uint8Array;
