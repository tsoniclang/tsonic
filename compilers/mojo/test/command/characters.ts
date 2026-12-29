function classify(value: char): uint32 {
    switch (value) {
        case char(","):
            return 1;
        case char("😀"):
            return 2;
        default:
            return 3;
    }
}

function narrow(value: char): uint32 {
    let result: uint32 = 0;
    try {
        result += uint32(value.code8);
    } catch (error) {
        result += 1000;
    } finally {
        result += 1;
    }
    try {
        result += uint32(value.code16);
    } catch (error) {
        result += 100000;
    } finally {
        result += 1;
    }
    return result;
}

export function main(): void {
    const empty = new char[2]();
    if (empty[1].code !== 0) {
        throw new Error("default");
    }
    const text = ",😀a";
    let sum: uint32 = 0;
    for (const scalar of text) {
        sum = sum * 10 + classify(scalar);
        if (scalar > char("a") && scalar.code !== 128512) {
            throw new Error("scalar");
        }
    }
    if (sum !== 123) {
        throw new Error("iteration");
    }
    if (narrow(char("\u007f")) !== 256) {
        throw new Error("ASCII");
    }
    if (narrow(char("\u0080")) !== 1130) {
        throw new Error("wide");
    }
    if (narrow(char("\uffff")) !== 66537) {
        throw new Error("BMP");
    }
    if (narrow(char("😀")) !== 101002) {
        throw new Error("supplementary");
    }
}
