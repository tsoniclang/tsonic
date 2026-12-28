// Fields arrive in JWK order, with the private components after the public ones.
import type { NativeCryptoKey } from "./handles";
import type { NativeSpec } from "./keys";

export declare function importPublic(spec: NativeSpec, data: owned<uint8[]>): Task<NativeCryptoKey>;
export declare function importFields(spec: NativeSpec, fields: owned<string[]>): Task<NativeCryptoKey>;
export declare function exportPublic(key: NativeCryptoKey): Task<uint8[]>;
export declare function exportFields(key: NativeCryptoKey): Task<string[]>;
