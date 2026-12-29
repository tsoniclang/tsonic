import { later } from "./turn";
import { record, notes } from "./boundary";
class Guard implements MustNotSuspend {
    @drop end(this: mut<Guard>): void { record(2); }
}
export async function run(): Task<int32[]> {
    { const held = new Guard(); record(1); }
    await later();
    record(3);
    return notes();
}
