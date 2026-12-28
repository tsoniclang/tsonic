import { once } from "lang:ownership";
import { replace } from "lang:storage";
type Stop = once<() => void>;
class Request {
    private stop: Stop | null;
    constructor(stop: owned<Stop>) { this.stop = move(stop); }
    detach(this: mut<Request>): void {
        const callback = replace(this.stop, null);
        if (callback !== null) callback();
    }
}
export function main(): void {
    let calls: uint32 = 0;
    {
        let request = new Request((): void => { calls += 1; });
        request.detach();
        request.detach();
    }
    if (calls !== 1) throw new Error("Detach");
}
