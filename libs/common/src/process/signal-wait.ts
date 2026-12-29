import { Rc } from "../rc";
import type { Signal } from "./signals";
import { ready } from "../executor/broker";
import { read } from "../io";

export async function nextSignal(source: owned<Rc<Signal>>): Task<boolean> {
    let data: uint8[1] = [0];
    while (source.value.live.load()) {
        try {
            const bytes = read(source.value.port, data, null);
            if (bytes !== null) {
                return bytes !== 0 && source.value.live.load();
            }
            await ready(source.value.port, false);
        } catch (error) {
            if (!source.value.live.load()) {
                return false;
            }
            throw move(error);
        }
    }
    return false;
}
