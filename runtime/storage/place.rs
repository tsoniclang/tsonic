/// # Safety
/// The checked arm must be present. The pointer must be readable for this operation.
pub unsafe fn inside<T>(slot: *const Option<T>) -> *const T {
    unsafe { (&*slot).as_ref().unwrap_unchecked() }
}

/// # Safety
/// The slice must be live and the index must have passed the language bounds check.
pub unsafe fn at<T>(slice: *const [T], index: u32) -> *const T {
    unsafe { slice.cast::<T>().add(index as usize) }
}

/// # Safety
/// The checked index must name a writable element in the live slice.
pub unsafe fn at_mut<T>(slice: *mut [T], index: u32) -> *mut T {
    unsafe { slice.cast::<T>().add(index as usize) }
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
