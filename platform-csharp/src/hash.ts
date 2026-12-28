import { CryptographicOperations } from "System.Security.Cryptography";

export function equal(a: Slice<uint8>, b: Slice<uint8>): boolean {
    return CryptographicOperations.FixedTimeEquals(a, b);
}
