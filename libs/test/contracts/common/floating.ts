import { halfText, bfloatText, singleText, doubleText } from "./numbers/format";
import { readHalf, readBFloat, readSingle, readDouble } from "./numbers/parse";

function special(): void {
    if (halfText(0x8000) !== "-0" || bfloatText(0) !== "0") {
        throw new Error("zero");
    }
    if (halfText(0x7c00) !== "Infinity" || singleText(0xff800000) !== "-Infinity") {
        throw new Error("infinity");
    }
    if (bfloatText(0xff81) !== "NaN" || doubleText(0x7ff8000000000000) !== "NaN") {
        throw new Error("NaN");
    }
    if (readDouble("") !== null || readSingle("+") !== null || readHalf(".1") !== null) {
        throw new Error("head");
    }
    if (readBFloat("1.") !== null || readDouble("0e-") !== null || readSingle("1e0 ") !== null) {
        throw new Error("tail");
    }
    if (readHalf("Infinity") !== null || readDouble("NaN") !== null || readSingle("１") !== null) {
        throw new Error("digit");
    }
    if ((readHalf("-0") ?? 0) !== 0x8000 || (readDouble("-1e-999999999999999") ?? 0) !== 0x8000000000000000) {
        throw new Error("signed zero");
    }
}

function midpoints(): void {
    if ((readHalf("1.00048828125") ?? 0) !== 0x3c00 || (readHalf("1.00146484375") ?? 0) !== 0x3c02) {
        throw new Error("half ties");
    }
    if ((readBFloat("+1.00390625") ?? 0) !== 0x3f80 || (readBFloat("1.00390625000000001") ?? 0) !== 0x3f81) {
        throw new Error("bfloat midpoint");
    }
    if ((readSingle("1.0000000596046447753906250001") ?? 0) !== 0x3f800001) {
        throw new Error("single rounding");
    }
    if ((readDouble("1.00000000000000011102230246251565404236316680908203125") ?? 0) !== 0x3ff0000000000000) {
        throw new Error("double tie");
    }
    if ((readHalf("65519") ?? 0) !== 0x7bff || readHalf("65520") !== null) {
        throw new Error("overflow");
    }
    if ((readHalf("0.0000000298023223876953125") ?? 1) !== 0) {
        throw new Error("underflow");
    }
    if ((readHalf("0.00000002980232238769531251") ?? 0) !== 1) {
        throw new Error("subnormal");
    }
}

function notation(): void {
    if (halfText(1) !== "6e-8" || halfText(0x7bff) !== "65500") {
        throw new Error("half");
    }
    if (bfloatText(1) !== "9e-41" || bfloatText(0x7f7f) !== "3.39e+38") {
        throw new Error("bfloat");
    }
    if (singleText(1) !== "1e-45" || singleText(0x7f7fffff) !== "3.4028235e+38") {
        throw new Error("single");
    }
    if (doubleText(0x3eb0c6f7a0b5ed8d) !== "0.000001" || doubleText(0x3e7ad7f29abcaf48) !== "1e-7") {
        throw new Error("small powers");
    }
    if (doubleText(0x4415af1d78b58c40) !== "100000000000000000000" || doubleText(0x444b1ae4d6e2ef50) !== "1e+21") {
        throw new Error("large powers");
    }
}

function checks(): boolean {
    special();
    midpoints();
    notation();
    return true;
}

const checked = comptime(checks());

export function main(): void {
    if (!checked || !checks()) {
        throw new Error("floating");
    }
    if (doubleText(1) !== "5e-324" || (readDouble("5e-324") ?? 0) !== 1) {
        throw new Error("double minimum");
    }
    if (doubleText(0x7fefffffffffffff) !== "1.7976931348623157e+308" || readDouble("1.7976931348623159e308") !== null) {
        throw new Error("double maximum");
    }
    let zeros = "0";
    for (let i: uint32 = 0; i < 10; i += 1) {
        zeros += zeros;
    }
    if ((readHalf("1.00048828125" + zeros + "1") ?? 0) !== 0x3c01) {
        throw new Error("discarded tail");
    }
    if ((readHalf("1" + zeros + "e-1024") ?? 0) !== 0x3c00) {
        throw new Error("cancelled exponent");
    }
}
