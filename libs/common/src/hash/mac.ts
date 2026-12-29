import { Mac } from "./keyed";
export { Mac } from "./keyed";

export function mac(name: string, key: Slice<uint8>, data: Slice<uint8>): uint8[] {
    const prepared = new Mac(name, key);
    return prepared.sign(data);
}
