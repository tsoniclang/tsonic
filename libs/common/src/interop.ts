import { operators } from "lang:arithmetic";
import { Clone, ThreadBound } from "lang:capabilities";
import { bfloat16 } from "lang:numbers";
import { Handle } from "platform:interop";
import { project } from "./numbers/exact";

type Numeric =
    | int8
    | uint8
    | int16
    | uint16
    | int32
    | uint32
    | int64
    | uint64
    | int128
    | uint128
    | float16
    | bfloat16
    | float32
    | float64;
type Payload = string | boolean | null | int128 | uint128 | float64 | Handle;

export class Unknown implements ThreadBound, Clone {
    private readonly value: Payload;

    private constructor(value: owned<Payload>) {
        this.value = move(value);
    }

    static from(x: null): Unknown {
        return new Unknown(x);
    }
    static from(x: string): Unknown {
        return new Unknown(x);
    }
    static from(x: boolean): Unknown {
        return new Unknown(x);
    }
    static from(x: Handle): Unknown {
        return new Unknown(x.clone());
    }

    static from(x: int8): Unknown {
        return new Unknown(int128(x));
    }
    static from(x: uint8): Unknown {
        return new Unknown(uint128(x));
    }
    static from(x: int16): Unknown {
        return new Unknown(int128(x));
    }
    static from(x: uint16): Unknown {
        return new Unknown(uint128(x));
    }
    static from(x: int32): Unknown {
        return new Unknown(int128(x));
    }
    static from(x: uint32): Unknown {
        return new Unknown(uint128(x));
    }
    static from(x: int64): Unknown {
        return new Unknown(int128(x));
    }
    static from(x: uint64): Unknown {
        return new Unknown(uint128(x));
    }
    static from(x: int128): Unknown {
        return new Unknown(x);
    }
    static from(x: uint128): Unknown {
        return new Unknown(x);
    }
    static from(x: float16): Unknown {
        return new Unknown(float64(x));
    }
    static from(x: bfloat16): Unknown {
        return new Unknown(float64(x));
    }
    static from(x: float32): Unknown {
        return new Unknown(float64(x));
    }
    static from(x: float64): Unknown {
        return new Unknown(x);
    }

    [operators.clone](this: Unknown): Unknown {
        if (is<Handle>(this.value)) {
            return Unknown.from(this.value);
        }
        return new Unknown(this.value);
    }

    asString(): string | null {
        return is<string>(this.value) ? this.value : null;
    }

    asBoolean(): boolean | null {
        return is<boolean>(this.value) ? this.value : null;
    }

    isAbsent(): boolean {
        return this.value === null;
    }

    asNumber<N extends Numeric>(): N | null {
        const target: N = 0;
        if (is<int128>(this.value)) {
            return project(this.value, target);
        }
        if (is<uint128>(this.value)) {
            return project(this.value, target);
        }
        if (is<float64>(this.value)) {
            return project(this.value, target);
        }
        return null;
    }
}
