// A list of uint8 is { data, count }. The bytes of `data` behind `count` are spare. `data` is always a plain Uint8Array.
export function makeBytes(data) {
    return { data, count: data.length };
}

// If there is no memory, the constructor of the array throws and the list is as before.
function allocate(list, size) {
    const data = new Uint8Array(size);
    data.set(list.count === list.data.length ? list.data : list.data.subarray(0, list.count));
    list.data = data;
}

// A valid byte capacity fits uint32. Only growth can exceed the count.
function grow(list, required, minimum = 0) {
    if (required > 0xffffffff) {
        process.exit(1);
    }
    allocate(list, Math.min(0xffffffff, Math.max(required, minimum, list.count * 2)));
}

export function addByte(list, value) {
    if (list.count === list.data.length) {
        grow(list, list.count + 1, 16);
    }
    list.data[list.count] = value;
    list.count += 1;
}

export function popByte(list) {
    if (list.count === 0) {
        return null;
    }
    list.count -= 1;
    return list.data[list.count];
}

// `index` has been checked.
export function removeByte(list, index) {
    const value = list.data[index];
    list.data.copyWithin(index, index + 1, list.count);
    list.count -= 1;
    return value;
}

// `index` is at most the count. If there is no memory, the list is as before.
export function insertByte(list, index, value) {
    if (list.count === list.data.length) {
        grow(list, list.count + 1, 16);
    }
    list.data.copyWithin(index + 1, index, list.count);
    list.data[index] = value;
    list.count += 1;
}

export function appendBytes(list, data, start, count, extra = 0) {
    const end = list.count + count;
    const needed = end + extra;
    if (needed > list.data.length) {
        grow(list, needed);
    }
    if (count === 1) {
        list.data[list.count] = data[start];
    } else if (count !== 0) {
        const bytes = start === 0 && count === data.length ? data : data.subarray(start, start + count);
        list.data.set(bytes, list.count);
    }
    list.count = end;
}

export function clearBytes(list) {
    list.count = 0;
}

// Takes away the first bytes, or all if there are fewer.
export function dropBytes(list, count) {
    if (count < list.count) {
        list.data.copyWithin(0, count, list.count);
    }
    list.count = Math.max(0, list.count - count);
}

export function reserveBytes(list, count) {
    if (count > list.data.length) {
        allocate(list, count);
    }
}

export function resizeBytes(list, count, value) {
    if (count > list.data.length) {
        allocate(list, count);
    }
    if (count > list.count) {
        list.data.fill(value, list.count, count);
    }
    list.count = count;
}

// The same bytes as a plain Uint8Array, also if they are a Buffer or a part of a larger array. Nothing is copied.
export function plainBytes(data) {
    return new Uint8Array(data.buffer, data.byteOffset, data.length);
}

// A list that takes over the bytes that a native file gives away.
export function takeBytes(data) {
    return makeBytes(plainBytes(data));
}

// The bytes from `start` to `end` for a native file, in the storage of the program.
export function viewOf(data, start, end) {
    return start === 0 && end === data.length ? data : data.subarray(start, end);
}

// The bytes from `start` to `end` in memory of their own. A library can keep them, and its Buffer can be a part of a larger one.
export function copyPart(data, start, end) {
    return new Uint8Array(data.subarray(start, end));
}

// A list with a copy of the bytes that a library gives.
export function bytesFrom(data) {
    return makeBytes(copyPart(data, 0, data.length));
}

// The same for a library that has a list of any type. It knows an array of numbers and no bytes.
export function copyNumbers(data, start, end) {
    return Array.from(data.subarray(start, end));
}
export function bytesOfNumbers(list) {
    return makeBytes(Uint8Array.from(list));
}

export function liveCount(sequence) {
    return sequence.count;
}

export function reserveAdditional(list, additional) {
    const size = list.count + additional;
    if (size > 0xffffffff) {
        process.exit(1);
    }
    reserveBytes(list, size);
}
