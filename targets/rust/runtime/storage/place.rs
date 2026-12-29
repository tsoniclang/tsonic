/// # Safety
/// The checked arm must be present. The pointer must be readable for this operation.
pub unsafe fn inside<T>(slot: *const Option<T>) -> *const T {
    unsafe { &*slot }.as_ref().expect("verified present arm")
}

/// Form an address without reading the slice. The caller must still check
/// the index before using the pointer to read or write storage.
pub fn at<T>(slice: *const [T], index: u32) -> *const T {
    slice.cast::<T>().wrapping_add(index as usize)
}

/// Preserve the original write permission without borrowing sibling elements.
pub fn at_mut<T>(slice: *mut [T], index: u32) -> *mut T {
    slice.cast::<T>().wrapping_add(index as usize)
}

/// # Safety
/// Move from a live, aligned value. Treat its storage as empty afterwards.
pub unsafe fn take<T>(place: *const T) -> T { unsafe { place.read() } }

/// # Safety
/// The slot must be aligned, writable and empty.
pub unsafe fn fill<T>(place: *mut T, value: T) { unsafe { place.write(value) } }

/// # Safety
/// The slot must be aligned, initialized and exclusively writable.
pub unsafe fn exchange<T>(place: *mut T, value: T) -> T { unsafe { place.replace(value) } }

/// Use the match only to locate a subobject. Keep the original allocation
/// and access rights, even when the address came from a shared pattern.
#[inline]
pub fn project<T, U>(base: *const T, part: &U) -> *const U {
    let address = core::ptr::from_ref(part).addr();
    debug_assert!(address >= base.addr() && address + size_of::<U>() <= base.addr() + size_of::<T>());
    base.cast::<U>().with_addr(address)
}

#[test]
fn siblings_keep_their_addresses() {
    struct Pair(i32, i32);
    let mut value = Some(Pair(3, 4));
    let base = &raw mut value;
    unsafe {
        let left = project(base, &(*base).as_ref().unwrap().0);
        let right = project(base, &(*base).as_ref().unwrap().1).cast_mut();
        *right += 1;
        assert_eq!((*left, *right), (3, 5));
    }
    let block = crate::Block::new(Pair(6, 7));
    unsafe {
        let left = &raw const (*block.payload()).0;
        let right = &raw mut (*block.payload().cast_mut()).1;
        *right += 1;
        assert_eq!((*left, *right), (6, 8));
    }
}

#[test]
fn addresses_do_not_require_an_element_borrow() {
    let mut values = [4, 7];
    let base: *mut [i32] = &raw mut values;
    assert_eq!(at(base, 0), base.cast::<i32>());
    assert_eq!(at_mut(base, 1), base.cast::<i32>().wrapping_add(1));
    let empty = std::ptr::slice_from_raw_parts_mut(std::ptr::dangling_mut::<i32>(), 0);
    assert_eq!(at_mut(empty, 0), empty.cast::<i32>());
}
