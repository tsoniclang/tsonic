use tsonic_pointers::index::*;

#[repr(align(16))]
struct Row([u32; 4]);

fn main() {
    let mut source = [1, 2, 3];
    let p = pointer(&mut source[1..]);
    // All accesses stay inside the source suffix. No slice is used concurrently.
    let q = p.offset(1);
    unsafe { q.write(&42) };
    assert_eq!(unsafe { q.offset(-1).read() }, 2);
    assert!(q.offset(-1) == p);
    assert_eq!(source, [1, 2, 42]);

    // Only initialized slots are read. Exclusive loans end before release.
    let mut empty = heapAllocate::<Row>(0).unwrap();
    assert!(unsafe { edit(&mut empty, 0, 0) }.is_empty());
    assert!(unsafe { view(&empty, 0) }.is_empty());
    unsafe { freeBlock(&empty, 0) };
    let mut zst = heapAllocate::<()>(3).unwrap();
    for i in 0..3 {
        unsafe { zst.offset(i).write(&()) }
    }
    assert_eq!(unsafe { edit(&mut zst, 1, 2) }.len(), 2);
    unsafe { freeBlock(&zst, 3) };
    let a = heapAllocate::<Row>(2).unwrap();
    unsafe { a.write(&Row([1; 4])) };
    let copied = unsafe { a.read() };
    unsafe { a.write(&copied) };
    assert!(heapAllocate::<[u8; 1usize << 32]>(u32::MAX).is_err());
    assert_eq!(unsafe { a.read() }.0, [1; 4]);
    let mut b = heapAllocate::<Row>(4).unwrap();
    unsafe { copyPrefix(&b, &a, 1) };
    unsafe { freeBlock(&a, 2) };
    unsafe { b.offset(1).write(&Row([2; 4])) };
    let second = unsafe { edit(&mut b, 1, 1) };
    second[0].0[0] = 7;
    assert_eq!(unsafe { view(&b, 2) }[0].0, [1; 4]);
    assert_eq!(unsafe { view(&b, 2) }[1].0, [7, 2, 2, 2]);
    unsafe { freeBlock(&b, 4) };
}
