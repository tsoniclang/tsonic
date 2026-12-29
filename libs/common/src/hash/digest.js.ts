import { size } from "./names";
import { digest as complete } from "platform:hash";

export function digest(name: string, data: Slice<uint8>): uint8[] {
    size(name);
    return complete(name, data);
}
