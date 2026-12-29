// The address of a field or indexed place consists of its owner and key.
// Local words and UnsafeCell are inline. A standalone home supplies key 0.
export function inline(value) {
    return value;
}
export function projectPlace(owner, key) {
    return owner;
}
export function loadPlace(owner, key) {
    return owner[key];
}
export function storePlace(owner, key, value) {
    owner[key] = value;
}

export function replacePlace(owner, key, value) {
    const old = owner[key];
    owner[key] = value;
    return old;
}

export function comparePlace(owner, key, expected, replacement) {
    const old = owner[key];
    if (old === expected) {
        owner[key] = replacement;
    }
    return old;
}

export function addI8(owner, key, value) {
    const old = owner[key];
    owner[key] = ((old + value) << 24) >> 24;
    return old;
}

export function addU8(owner, key, value) {
    const old = owner[key];
    owner[key] = (old + value) & 255;
    return old;
}

export function addI16(owner, key, value) {
    const old = owner[key];
    owner[key] = ((old + value) << 16) >> 16;
    return old;
}

export function addU16(owner, key, value) {
    const old = owner[key];
    owner[key] = (old + value) & 65535;
    return old;
}

export function addI32(owner, key, value) {
    const old = owner[key];
    owner[key] = (old + value) | 0;
    return old;
}

export function addU32(owner, key, value) {
    const old = owner[key];
    owner[key] = (old + value) >>> 0;
    return old;
}

export function addI64(owner, key, value) {
    const old = owner[key];
    owner[key] = BigInt.asIntN(64, old + value);
    return old;
}

export function addU64(owner, key, value) {
    const old = owner[key];
    owner[key] = BigInt.asUintN(64, old + value);
    return old;
}
