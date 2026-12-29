import { drop } from "lang:classes";
import { log } from "./edge";
import { listen } from "./listener";

function again(left: int32): void {
    listen(
        move((): void => {
            log(left);
            if (left > 0) {
                again(left - 1);
            }
        }),
    );
}

class Owner {
    use(): void {
        log(4);
    }
    @drop end(this: mut<Owner>): void {
        try {
            again(1);
        } catch (e) {
            log(-1);
        }
    }
}

export function main(): void {
    again(2);
    const owner = new Owner();
    listen(move((): void => owner.use()));
}
