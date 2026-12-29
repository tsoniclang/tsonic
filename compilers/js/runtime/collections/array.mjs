// A constant array that is mostly zero: these elements differ.
export function change(array, positions, values) {
    for (let index = 0; index < positions.length; index += 1) {
        array[positions[index]] = values[index];
    }
    return array;
}

// The new length is visible even during the first end. Continue after failures and throw the last one.
export function cutList(list, count, release) {
    if (count >= list.length) {
        return;
    }
    const detached = list.splice(count);
    let failed = false,
        last;
    while (detached.length !== 0) {
        try {
            release(detached.pop());
        } catch (error) {
            failed = true;
            last = error;
        }
    }
    if (failed) {
        throw last;
    }
}

// The elements at these positions, as far as the list has them.
export function gaps(list, positions) {
    const result = [];
    for (const position of positions) {
        if (position < list.length) {
            result.push(list[position]);
        }
    }
    return result;
}

// Takes the elements at these positions out of the list. The positions rise.
export function leaveOut(list, positions) {
    let next = 0,
        count = 0;
    for (let index = 0; index < list.length; index += 1) {
        if (index === positions[next]) {
            next += 1;
        } else {
            list[count++] = list[index];
        }
    }
    list.length = count;
    return list;
}

// `copy` gives one more value of its own for each new element. `copy` and `release` are null if there is nothing to do.
// Puts `count` elements of `data`, from `start` on, behind the last one.
export function appendAll(list, data, start, count, copy) {
    for (let index = start; index < start + count; index += 1) {
        list.push(copy === null ? data[index] : copy(data[index]));
    }
}

export function resizeList(list, count, value, copy, release) {
    if (list.length < count) {
        if (copy === null) {
            const start = list.length;
            list.length = count;
            if (start === 0) {
                list.fill(value);
            } else {
                list.fill(value, start);
            }
        } else {
            while (list.length < count) {
                list.push(copy(value));
            }
        }
        return;
    }
    if (release !== null) {
        cutList(list, count, release);
    } else if (list.length > count) {
        list.length = count;
    }
}

// A packed vector has the storage of its lanes. Neither side shares a
// mutable array with the other, including when the lanes are typed.
export function copyLanes(values) {
    return values.slice();
}

export function loadLanes(result, slice, start) {
    for (let index = 0; index < result.length; index += 1) {
        result[index] = slice.data[slice.start + start + index];
    }
    return result;
}

export function gatherLanes(result, slice, positions) {
    for (let index = 0; index < result.length; index += 1) {
        result[index] = slice.data[slice.start + positions[index]];
    }
    return result;
}

export function storeLanes(value, slice, start) {
    for (let index = 0; index < value.length; index += 1) {
        slice.data[slice.start + start + index] = value[index];
    }
}

// The writer checks the constructor name and the element domain together.
export function typedArray(name, elements) {
    return new globalThis[name](elements);
}
export function listFrom(elements) {
    return Array.from(elements);
}

// SA presents the remaining capacity as an additional count. Ordinary
// JavaScript arrays have no reserve operation. Their arguments still run.
export function lengthOf(list) {
    return list.length;
}
export function pushItem(list, item) {
    list.push(item);
}
export function insertItem(list, index, item) {
    list.splice(index, 0, item);
}
export function popItem(list) {
    return list.length === 0 ? null : list.pop();
}
export function reserveItems(list, additional) {}

export function clearItems(list, release) {
    if (release === null) {
        list.length = 0;
    } else {
        cutList(list, 0, release);
    }
}
