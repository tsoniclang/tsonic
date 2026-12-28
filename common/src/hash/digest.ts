import { Engine } from "./engine";

export function digest(name: string, data: Slice<uint8>): uint8[] {
    let state = new Engine(name);
    state.update(data);
    return state.digest();
}
