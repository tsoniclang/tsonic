import { contains } from "common:text";
import { add, multiply, negate, power, shiftLeft, subtract, toInt32, toInt64, toInt8, toUint32 } from "common:checked";
import { Gpu } from "gpu:core";

function calculate(which: uint32, x: int32): int32 {
    if (which === 0) {
        return int32(int8(float32(x) + 0.75));
    }
    if (which === 1) {
        return int32(toInt8(x));
    }
    if (which === 2) {
        return add(x, 1);
    }
    if (which === 3) {
        return subtract(x, 1);
    }
    if (which === 4) {
        return multiply(x, 2);
    }
    if (which === 5) {
        return negate(x);
    }
    if (which === 6) {
        return power(toInt32(2), toUint32(x));
    }
    if (which === 7) {
        return shiftLeft(toInt32(1), toUint32(x));
    }
    if (which === 8) {
        return int32(1) << uint32(x);
    }
    if (which === 9) {
        return int32(-8) >> uint32(x);
    }
    if (which === 10) {
        return int32(-8) >>> uint32(x);
    }
    if (which === 11) {
        return int32(multiply(toInt64(x), 4294967297));
    }
    return int32(float32(x) / float32(x));
}

function conversion(which: uint32): boolean {
    return which === 0 || which === 12;
}

function cpu(which: uint32, bad: int32, expected: int32): void {
    if (calculate(which, 2) !== expected) {
        throw new Error("wrong host result");
    }
    try {
        calculate(which, bad);
    } catch (error) {
        if (conversion(which) && error.message.contains("value does not fit")) {
            return;
        }
        if (which >= 8 && which <= 10 && error.message.contains("shift count")) {
            return;
        }
        if (!conversion(which) && (which < 8 || which > 10) && error.message.contains("result does not fit")) {
            return;
        }
        throw new Error("wrong host fault");
    }
    throw new Error("missing host error");
}

export async function main(): Task<void> {
    const bad: int32[] = [
        128, 128, 2147483647, -2147483648, 2147483647, -2147483648, 31, 31, 32, 32, 32, -2147483648, 0,
    ];
    const expected: int32[] = [2, 2, 3, 1, 4, -2, 4, 4, 4, -2, 1073741822, 2, 1];
    for (let i: uint32 = 0; i < bad.len(); i += 1) {
        cpu(i, bad[i], expected[i]);
    }
    const gpu = await Gpu.first();
    if (gpu === null) {
        return;
    }
    const output = gpu.empty<int32>(2);
    for (let i: uint32 = 0; i < bad.len(); i += 1) {
        const which = i;
        const invalid = bad[i];
        gpu.each(2, at => at.set(output, calculate(which, at.index === 0 ? invalid : 2) + int32(which) + 1));
        let failed = false;
        try {
            await gpu.done();
        } catch (error) {
            const label = conversion(which) ? "Invalid GPU conversion" : "GPU numeric overflow or invalid shift";
            failed = error.message.contains(label) && error.message.contains("main.ts:");
        }
        if (!failed) {
            throw new Error("missing device error or location");
        }
        const result = await output.read();
        if (result[0] !== int32(i) + 1 || result[1] !== expected[i] + int32(i) + 1) {
            throw new Error("wrong lane result after numeric error");
        }
    }
    gpu.each(2, at => at.set(output, calculate(0, 4)));
    if ((await output.read())[0] !== 4) {
        throw new Error("numeric error affected the next launch");
    }
}
