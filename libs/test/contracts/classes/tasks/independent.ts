import { once } from "lang:ownership";
import { replace } from "lang:storage";
type Stop = once<() => void>;
class Request {
    private stop: Stop | null;
    constructor(stop: owned<Stop>) {
        this.stop = move(stop);
    }
    detach(this: mut<Request>): boolean {
        const callback = replace(this.stop, null);
        if (callback === null) {
            return false;
        }
        callback();
        return true;
    }
}
export function main(): void {
    let request = new Request((): void => {});
    if (!request.detach() || request.detach()) {
        throw new Error("Detach");
    }
}
