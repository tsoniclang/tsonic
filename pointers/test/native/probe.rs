use tsonic_pointers::index::*;

#[repr(align(16))]
struct Row([u32; 4]);

fn main() {
    let mut source = [1, 2, 3];
    let p = pointer(&mut source[1..]);
    // All accesses stay inside the source suffix. No slice is used concurrently.
    unsafe {
        let q = p.offset(1);
        q.write(&42);
        assert_eq!(q.offset(-1).read(), 2);
        assert!(q.offset(-1) == p);
    }
    assert_eq!(source, [1, 2, 42]);

    // Only initialized slots are read. Exclusive loans end before release.
    unsafe {
        let mut empty = heapAllocate::<Row>(0).unwrap();
        assert!(edit(&mut empty, 0, 0).is_empty());
        assert!(view(&empty, 0).is_empty());
        freeBlock(&empty, 0);
        let mut zst = heapAllocate::<()>(3).unwrap();
        for i in 0..3 {
            zst.offset(i).write(&())
        }
        assert_eq!(edit(&mut zst, 1, 2).len(), 2);
        freeBlock(&zst, 3);
        let a = heapAllocate::<Row>(2).unwrap();
        a.write(&Row([1; 4]));
        a.write(&a.read());
        assert!(heapAllocate::<[u8; 1usize << 32]>(u32::MAX).is_err());
        assert_eq!(a.read().0, [1; 4]);
        let mut b = heapAllocate::<Row>(4).unwrap();
        copyPrefix(&b, &a, 1);
        freeBlock(&a, 2);
        b.offset(1).write(&Row([2; 4]));
        edit(&mut b, 1, 1)[0].0[0] = 7;
        assert_eq!(view(&b, 2)[0].0, [1; 4]);
        assert_eq!(view(&b, 2)[1].0, [7, 2, 2, 2]);
        freeBlock(&b, 4);
    }
}
