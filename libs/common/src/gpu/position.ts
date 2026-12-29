import type { Triple } from "./shape";

export function linear(point: Triple, extent: Triple): uint32 {
    return point.x + extent.x * (point.y + extent.y * point.z);
}

export function active(point: Triple, extent: Triple): boolean {
    return point.x < extent.x && point.y < extent.y && point.z < extent.z;
}

export function threads(shape: Triple): uint32 {
    return shape.x * shape.y * shape.z;
}

export function lane(index: uint32, width: uint32): uint32 {
    return index % width;
}

export function waveIndex(index: uint32, width: uint32): uint32 {
    return index / width;
}

// Width is an invalid index. Check it before shifting a membership bit.
export function up(lane: uint32, width: uint32, offset: uint32): uint32 {
    return offset > lane ? width : lane - offset;
}

export function down(lane: uint32, width: uint32, offset: uint32): uint32 {
    return offset >= width - lane ? width : lane + offset;
}

export function swap(lane: uint32, mask: uint32): uint32 {
    return lane ^ mask;
}

export function participant(mask: uint64, width: uint32, source: uint32): boolean {
    if (source >= width) {
        return false;
    }
    const bit: uint64 = 1;
    return (mask & (bit << source)) !== 0;
}
