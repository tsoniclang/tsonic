import { failClose, drain, record } from "./boundary";
function close(): void { try { failClose(); } catch { record(2); } }
class Handle {
    @drop release(this: mut<Handle>): void { close(); }
}
function send<T extends Sendable>(h: owned<T>): T { return move(h); }
export function run(n: int32): int32 {
    { const h = send(new Handle()); }
    return n + drain();
}