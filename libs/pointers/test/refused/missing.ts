import { pointer, Heap, AllocatedList, AllocatedBox } from "@tsonic/pointers";

export function main(): void {
    let values: uint8[] = [1];
    const first = pointer(values.slice(0));
    const heap = new Heap<uint8>();
    const list = new AllocatedList<uint8, Heap<uint8>>(heap);
    const box = new AllocatedBox<uint8, Heap<uint8>>(1, heap);
    heap.release(heap.allocate(1), 1);
}
