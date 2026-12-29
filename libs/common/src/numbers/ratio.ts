import { Natural } from "./natural";

export class Ratio {
    value: Natural;
    unit: Natural;

    constructor(value: owned<Natural>) {
        this.value = move(value);
        this.unit = new Natural(1);
    }

    scale2(this: mut<Ratio>, power: int32): void {
        if (power < 0) {
            this.unit.twos(uint32(-power));
        } else {
            this.value.twos(uint32(power));
        }
    }

    scale10(this: mut<Ratio>, power: int32): void {
        if (power < 0) {
            this.unit.tens(uint32(-power));
        } else {
            this.value.tens(uint32(power));
        }
    }

    // The normalized ratio is below the radix. Leave just its fractional part.
    digit(this: mut<Ratio>): uint64 {
        let result: uint64 = 0;
        while (this.value.compare(this.unit) >= 0) {
            this.value.subtract(this.unit);
            result += 1;
        }
        return result;
    }
}
