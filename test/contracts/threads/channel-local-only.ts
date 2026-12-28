import { channel, spawn, type Sender } from "common:threads";
import { ThreadBound } from "lang:capabilities";

class Window implements ThreadBound {}
function transfer(sender: owned<Sender<Window>>): void { sender.send(new Window()); }

// SEND01. Even an empty endpoint would allow a Window to cross later.
export function main(): void {
    const { sender } = channel<Window>(1);
    spawn<void>(() => transfer(move(sender)));
}
