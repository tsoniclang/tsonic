import { Unknown } from "common:interop";
import { bfloat16 } from "lang:numbers";

function integers(): void {
    const n = Unknown.from(3);
    const three = n.asNumber<float64>();
    if (n.asString() !== null || three === null || three !== 3.0) {
        throw new Error("Kind");
    }
    const high = Unknown.from(uint128(1) << 127);
    const unsigned = high.asNumber<uint128>();
    if (high.asNumber<int128>() !== null || unsigned === null || unsigned !== uint128(1) << 127) {
        throw new Error("Signed range");
    }
    const max = Unknown.from(uint128(340282366920938463463374607431768211455));
    if (max.asNumber<float64>() !== null || Unknown.from(int64(9007199254740993)).asNumber<float64>() !== null) {
        throw new Error("Rounded integer");
    }
    if (Unknown.from(int32(-1)).asNumber<uint8>() !== null || Unknown.from(uint32(256)).asNumber<uint8>() !== null) {
        throw new Error("Narrow range");
    }
}

function floating(): void {
    const neg = Unknown.from(float64(-0.0));
    const zero = neg.asNumber<float32>();
    if (zero === null || !(1.0 / zero < 0.0) || neg.asNumber<int32>() !== null) {
        throw new Error("Zero");
    }
    const integral = Unknown.from(float64(3.0)).asNumber<int32>();
    if (integral === null || integral !== 3 || Unknown.from(float64(3.5)).asNumber<int32>() !== null) {
        throw new Error("Fraction");
    }
    const wide = Unknown.from(float64(uint128(1) << 127));
    if (wide.asNumber<int128>() !== null || wide.asNumber<uint128>() === null) {
        throw new Error("Cutoff");
    }
    const half = Unknown.from(float64(257.0));
    if (half.asNumber<bfloat16>() !== null || half.asNumber<float16>() === null) {
        throw new Error("Precision");
    }
}

export function main(): void {
    integers();
    floating();
    const text = Unknown.from("1");
    const copy = text.clone();
    const word = text.asString();
    const duplicate = copy.asString();
    if (word === null || word !== "1" || copy.asNumber<int32>() !== null || duplicate === null || duplicate !== "1") {
        throw new Error("Text");
    }
    const no = Unknown.from(false);
    const flag = no.asBoolean();
    if (flag === null || flag !== false || no.isAbsent() || !Unknown.from(null).isAbsent()) {
        throw new Error("Tag");
    }
}
