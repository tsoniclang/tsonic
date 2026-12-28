import { size } from "./names";
import { mac as complete } from "platform:hash";
export { Mac } from "./keyed";

export function mac(name: string, key: Slice<uint8>, data: Slice<uint8>): uint8[] {
    size(name);
    return complete(name, key, data);
}
