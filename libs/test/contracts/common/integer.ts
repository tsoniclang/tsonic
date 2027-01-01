import {
    parseInt8,
    parseInt16,
    parseInt32,
    parseInt64,
    parseUint8,
    parseUint16,
    parseUint32,
    parseUint64,
    signedText,
    unsignedText,
} from "./numbers/integer";

function signedCases(): void {
    if ((parseInt8("127") ?? 0) !== 127 || (parseInt8("-128") ?? 0) !== -128) {
        throw new Error("int8");
    }
    if (parseInt8("128") !== null || parseInt8("-129") !== null) {
        throw new Error("int8 overflow");
    }
    if ((parseInt16("-32768") ?? 0) !== -32768 || (parseInt16("32767") ?? 0) !== 32767) {
        throw new Error("int16");
    }
    if (parseInt16("-32769") !== null || parseInt16("32768") !== null) {
        throw new Error("int16 overflow");
    }
    if ((parseInt32("-2147483648") ?? 0) !== -2147483648 || (parseInt32("2147483647") ?? 0) !== 2147483647) {
        throw new Error("int32");
    }
    if (parseInt32("-2147483649") !== null || parseInt32("2147483648") !== null) {
        throw new Error("int32 overflow");
    }
    const min = parseInt64("-9223372036854775808");
    if (min === null || signedText(int128(min)) !== "-9223372036854775808") {
        throw new Error("int64 min");
    }
    const max = parseInt64("9223372036854775807");
    if (max === null || signedText(int128(max)) !== "9223372036854775807") {
        throw new Error("int64 max");
    }
    if (parseInt64("-9223372036854775809") !== null || parseInt64("9223372036854775808") !== null) {
        throw new Error("int64 overflow");
    }
}

function checks(): boolean {
    signedCases();
    for (const invalid of ["", "+", "-", " 1", "1 ", "0+", "3\n", "٥", "1e2", "0xA", "1_0", "--0"]) {
        if (parseInt64(invalid) !== null || parseUint64(invalid) !== null) {
            throw new Error("syntax");
        }
    }
    if ((parseUint8("-0") ?? 1) !== 0 || parseUint8("-01") !== null || (parseUint8("+0255") ?? 0) !== 255) {
        throw new Error("uint8");
    }
    if (parseUint8("256") !== null || (parseUint16("65535") ?? 0) !== 65535 || parseUint16("65536") !== null) {
        throw new Error("uint16");
    }
    if ((parseUint32("4294967295") ?? 0) !== 4294967295 || parseUint32("4294967296") !== null) {
        throw new Error("uint32");
    }
    const max = parseUint64("00018446744073709551615");
    if (max === null || unsignedText(uint128(max)) !== "18446744073709551615") {
        throw new Error("uint64 max");
    }
    if (parseUint64("18446744073709551616") !== null || parseUint64("20000000000000000000") !== null) {
        throw new Error("uint64 overflow");
    }
    if (unsignedText(0) !== "0" || signedText(-1234567890) !== "-1234567890") {
        throw new Error("decimal text");
    }
    return true;
}

const verified = comptime(checks());
export function main(): void {
    if (!verified || !checks()) {
        throw new Error("integer");
    }
}
