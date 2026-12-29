// RFC 7932 format constants. See common/RFC7932-NOTICE.txt.
export type Transform = { before: uint8[]; action: uint32; after: uint8[] };

function group0(id: uint32): Transform {
    if (id === 0) {
        return { before: [], action: 0, after: [] };
    }
    if (id === 1) {
        return { before: [], action: 0, after: [32] };
    }
    if (id === 2) {
        return { before: [32], action: 0, after: [32] };
    }
    if (id === 3) {
        return { before: [], action: 3, after: [] };
    }
    if (id === 4) {
        return { before: [], action: 1, after: [32] };
    }
    if (id === 5) {
        return { before: [], action: 0, after: [32, 116, 104, 101, 32] };
    }
    if (id === 6) {
        return { before: [32], action: 0, after: [] };
    }
    if (id === 7) {
        return { before: [115, 32], action: 0, after: [32] };
    }
    if (id === 8) {
        return { before: [], action: 0, after: [32, 111, 102, 32] };
    }
    if (id === 9) {
        return { before: [], action: 1, after: [] };
    }
    if (id === 10) {
        return { before: [], action: 0, after: [32, 97, 110, 100, 32] };
    }
    if (id === 11) {
        return { before: [], action: 4, after: [] };
    }
    if (id === 12) {
        return { before: [], action: 12, after: [] };
    }
    if (id === 13) {
        return { before: [44, 32], action: 0, after: [32] };
    }
    if (id === 14) {
        return { before: [], action: 0, after: [44, 32] };
    }
    if (id === 15) {
        return { before: [32], action: 1, after: [32] };
    }
    if (id === 16) {
        return { before: [], action: 0, after: [32, 105, 110, 32] };
    }
    if (id === 17) {
        return { before: [], action: 0, after: [32, 116, 111, 32] };
    }
    if (id === 18) {
        return { before: [101, 32], action: 0, after: [32] };
    }
    if (id === 19) {
        return { before: [], action: 0, after: [34] };
    }
    if (id === 20) {
        return { before: [], action: 0, after: [46] };
    }
    if (id === 21) {
        return { before: [], action: 0, after: [34, 62] };
    }
    if (id === 22) {
        return { before: [], action: 0, after: [10] };
    }
    if (id === 23) {
        return { before: [], action: 14, after: [] };
    }
    if (id === 24) {
        return { before: [], action: 0, after: [93] };
    }
    if (id === 25) {
        return { before: [], action: 0, after: [32, 102, 111, 114, 32] };
    }
    if (id === 26) {
        return { before: [], action: 5, after: [] };
    }
    if (id === 27) {
        return { before: [], action: 13, after: [] };
    }
    if (id === 28) {
        return { before: [], action: 0, after: [32, 97, 32] };
    }
    if (id === 29) {
        return { before: [], action: 0, after: [32, 116, 104, 97, 116, 32] };
    }
    if (id === 30) {
        return { before: [32], action: 1, after: [] };
    }
    if (id === 31) {
        return { before: [], action: 0, after: [46, 32] };
    }
    throw new Error("Invalid Brotli transform");
}

function group32(id: uint32): Transform {
    if (id === 32) {
        return { before: [46], action: 0, after: [] };
    }
    if (id === 33) {
        return { before: [32], action: 0, after: [44, 32] };
    }
    if (id === 34) {
        return { before: [], action: 6, after: [] };
    }
    if (id === 35) {
        return { before: [], action: 0, after: [32, 119, 105, 116, 104, 32] };
    }
    if (id === 36) {
        return { before: [], action: 0, after: [39] };
    }
    if (id === 37) {
        return { before: [], action: 0, after: [32, 102, 114, 111, 109, 32] };
    }
    if (id === 38) {
        return { before: [], action: 0, after: [32, 98, 121, 32] };
    }
    if (id === 39) {
        return { before: [], action: 7, after: [] };
    }
    if (id === 40) {
        return { before: [], action: 8, after: [] };
    }
    if (id === 41) {
        return { before: [32, 116, 104, 101, 32], action: 0, after: [] };
    }
    if (id === 42) {
        return { before: [], action: 15, after: [] };
    }
    if (id === 43) {
        return { before: [], action: 0, after: [46, 32, 84, 104, 101, 32] };
    }
    if (id === 44) {
        return { before: [], action: 2, after: [] };
    }
    if (id === 45) {
        return { before: [], action: 0, after: [32, 111, 110, 32] };
    }
    if (id === 46) {
        return { before: [], action: 0, after: [32, 97, 115, 32] };
    }
    if (id === 47) {
        return { before: [], action: 0, after: [32, 105, 115, 32] };
    }
    if (id === 48) {
        return { before: [], action: 18, after: [] };
    }
    if (id === 49) {
        return { before: [], action: 12, after: [105, 110, 103, 32] };
    }
    if (id === 50) {
        return { before: [], action: 0, after: [10, 9] };
    }
    if (id === 51) {
        return { before: [], action: 0, after: [58] };
    }
    if (id === 52) {
        return { before: [32], action: 0, after: [46, 32] };
    }
    if (id === 53) {
        return { before: [], action: 0, after: [101, 100, 32] };
    }
    if (id === 54) {
        return { before: [], action: 11, after: [] };
    }
    if (id === 55) {
        return { before: [], action: 9, after: [] };
    }
    if (id === 56) {
        return { before: [], action: 17, after: [] };
    }
    if (id === 57) {
        return { before: [], action: 0, after: [40] };
    }
    if (id === 58) {
        return { before: [], action: 1, after: [44, 32] };
    }
    if (id === 59) {
        return { before: [], action: 19, after: [] };
    }
    if (id === 60) {
        return { before: [], action: 0, after: [32, 97, 116, 32] };
    }
    if (id === 61) {
        return { before: [], action: 0, after: [108, 121, 32] };
    }
    if (id === 62) {
        return { before: [32, 116, 104, 101, 32], action: 0, after: [32, 111, 102, 32] };
    }
    if (id === 63) {
        return { before: [], action: 16, after: [] };
    }
    throw new Error("Invalid Brotli transform");
}

function group64(id: uint32): Transform {
    if (id === 64) {
        return { before: [], action: 20, after: [] };
    }
    if (id === 65) {
        return { before: [32], action: 1, after: [44, 32] };
    }
    if (id === 66) {
        return { before: [], action: 1, after: [34] };
    }
    if (id === 67) {
        return { before: [46], action: 0, after: [40] };
    }
    if (id === 68) {
        return { before: [], action: 2, after: [32] };
    }
    if (id === 69) {
        return { before: [], action: 1, after: [34, 62] };
    }
    if (id === 70) {
        return { before: [], action: 0, after: [61, 34] };
    }
    if (id === 71) {
        return { before: [32], action: 0, after: [46] };
    }
    if (id === 72) {
        return { before: [46, 99, 111, 109, 47], action: 0, after: [] };
    }
    if (id === 73) {
        return { before: [32, 116, 104, 101, 32], action: 0, after: [32, 111, 102, 32, 116, 104, 101, 32] };
    }
    if (id === 74) {
        return { before: [], action: 1, after: [39] };
    }
    if (id === 75) {
        return { before: [], action: 0, after: [46, 32, 84, 104, 105, 115, 32] };
    }
    if (id === 76) {
        return { before: [], action: 0, after: [44] };
    }
    if (id === 77) {
        return { before: [46], action: 0, after: [32] };
    }
    if (id === 78) {
        return { before: [], action: 1, after: [40] };
    }
    if (id === 79) {
        return { before: [], action: 1, after: [46] };
    }
    if (id === 80) {
        return { before: [], action: 0, after: [32, 110, 111, 116, 32] };
    }
    if (id === 81) {
        return { before: [32], action: 0, after: [61, 34] };
    }
    if (id === 82) {
        return { before: [], action: 0, after: [101, 114, 32] };
    }
    if (id === 83) {
        return { before: [32], action: 2, after: [32] };
    }
    if (id === 84) {
        return { before: [], action: 0, after: [97, 108, 32] };
    }
    if (id === 85) {
        return { before: [32], action: 2, after: [] };
    }
    if (id === 86) {
        return { before: [], action: 0, after: [61, 39] };
    }
    if (id === 87) {
        return { before: [], action: 2, after: [34] };
    }
    if (id === 88) {
        return { before: [], action: 1, after: [46, 32] };
    }
    if (id === 89) {
        return { before: [32], action: 0, after: [40] };
    }
    if (id === 90) {
        return { before: [], action: 0, after: [102, 117, 108, 32] };
    }
    if (id === 91) {
        return { before: [32], action: 1, after: [46, 32] };
    }
    if (id === 92) {
        return { before: [], action: 0, after: [105, 118, 101, 32] };
    }
    if (id === 93) {
        return { before: [], action: 0, after: [108, 101, 115, 115, 32] };
    }
    if (id === 94) {
        return { before: [], action: 2, after: [39] };
    }
    if (id === 95) {
        return { before: [], action: 0, after: [101, 115, 116, 32] };
    }
    throw new Error("Invalid Brotli transform");
}

function group96(id: uint32): Transform {
    if (id === 96) {
        return { before: [32], action: 1, after: [46] };
    }
    if (id === 97) {
        return { before: [], action: 2, after: [34, 62] };
    }
    if (id === 98) {
        return { before: [32], action: 0, after: [61, 39] };
    }
    if (id === 99) {
        return { before: [], action: 1, after: [44] };
    }
    if (id === 100) {
        return { before: [], action: 0, after: [105, 122, 101, 32] };
    }
    if (id === 101) {
        return { before: [], action: 2, after: [46] };
    }
    if (id === 102) {
        return { before: [194, 160], action: 0, after: [] };
    }
    if (id === 103) {
        return { before: [32], action: 0, after: [44] };
    }
    if (id === 104) {
        return { before: [], action: 1, after: [61, 34] };
    }
    if (id === 105) {
        return { before: [], action: 2, after: [61, 34] };
    }
    if (id === 106) {
        return { before: [], action: 0, after: [111, 117, 115, 32] };
    }
    if (id === 107) {
        return { before: [], action: 2, after: [44, 32] };
    }
    if (id === 108) {
        return { before: [], action: 1, after: [61, 39] };
    }
    if (id === 109) {
        return { before: [32], action: 1, after: [44] };
    }
    if (id === 110) {
        return { before: [32], action: 2, after: [61, 34] };
    }
    if (id === 111) {
        return { before: [32], action: 2, after: [44, 32] };
    }
    if (id === 112) {
        return { before: [], action: 2, after: [44] };
    }
    if (id === 113) {
        return { before: [], action: 2, after: [40] };
    }
    if (id === 114) {
        return { before: [], action: 2, after: [46, 32] };
    }
    if (id === 115) {
        return { before: [32], action: 2, after: [46] };
    }
    if (id === 116) {
        return { before: [], action: 2, after: [61, 39] };
    }
    if (id === 117) {
        return { before: [32], action: 2, after: [46, 32] };
    }
    if (id === 118) {
        return { before: [32], action: 1, after: [61, 34] };
    }
    if (id === 119) {
        return { before: [32], action: 2, after: [61, 39] };
    }
    if (id === 120) {
        return { before: [32], action: 1, after: [61, 39] };
    }
    throw new Error("Invalid Brotli transform");
}

export function transform(id: uint32): Transform {
    if (id < 32) {
        return group0(id);
    }
    if (id < 64) {
        return group32(id);
    }
    if (id < 96) {
        return group64(id);
    }
    return group96(id);
}
