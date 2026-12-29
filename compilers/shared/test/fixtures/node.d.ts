// Only the Node operations used by the TypeScript test clients.
interface ImportMeta {
    readonly url: string;
    readonly dirname: string;
    resolve(specifier: string): string;
}

declare class URL {
    constructor(input: string, base?: string | URL);
    readonly href: string;
}

declare function structuredClone(
    value: Uint8Array<ArrayBuffer>,
    options: { transfer: ArrayBuffer[] },
): Uint8Array<ArrayBuffer>;

declare class TextEncoder {
    encode(text: string): Uint8Array<ArrayBuffer>;
}

declare class TextDecoder {
    decode(bytes: Uint8Array): string;
}

declare module "node:test" {
    export function test(name: string, body: () => void | Promise<void>): void;
}

declare module "node:assert/strict" {
    interface Assertions {
        ok(value: unknown, message?: string): asserts value;
        equal<T>(actual: unknown, expected: T, message?: string): asserts actual is T;
        strictEqual<T>(actual: unknown, expected: T, message?: string): asserts actual is T;
        notEqual(actual: unknown, expected: unknown, message?: string): void;
        deepEqual(actual: unknown, expected: unknown, message?: string): void;
        fail(message?: string): never;
        doesNotMatch(text: string, pattern: RegExp, message?: string): void;
        throws(
            body: () => unknown,
            expected?: RegExp | { code: string } | (new (...args: never[]) => Error),
            message?: string,
        ): void;
        readonly AssertionError: new (...args: never[]) => Error;
    }
    const assert: Assertions;
    export default assert;
}

declare module "node:fs" {
    interface Kind {
        isDirectory(): boolean;
        isFile(): boolean;
    }
    interface Entry extends Kind {
        readonly name: string;
        readonly parentPath: string;
    }
    export function readFileSync(file: string): Uint8Array<ArrayBuffer>;
    export function readFileSync(file: string | URL, encoding: "utf8"): string;
    export function statSync(path: string): Kind;
    export function statSync(path: string, options: { throwIfNoEntry: false }): Kind | undefined;
    export function readdirSync(
        path: string,
        options: { recursive?: boolean; encoding?: "utf8"; withFileTypes: true },
    ): Entry[];
    export function readdirSync(path: string, options: { recursive: true; encoding: "utf8" }): string[];
}

declare module "node:path/posix" {
    export const sep: "/";
    export function join(...parts: string[]): string;
    export function dirname(path: string): string;
    export function basename(path: string): string;
    export function normalize(path: string): string;
    export function extname(path: string): string;
}

declare module "node:path" {
    export const sep: string;
    export const posix: typeof import("node:path/posix");
    export function join(...parts: string[]): string;
    export function relative(from: string, to: string): string;
}
