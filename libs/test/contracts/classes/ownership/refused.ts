import { replace } from "common:ownership";

// Refuse the indicated use. A read grant cannot be exchanged.
function bad(input: uint32[]): uint32[] {
    return replace(input, []);
}
export function main(): void {
    bad([1]);
}
