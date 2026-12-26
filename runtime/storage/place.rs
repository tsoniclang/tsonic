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
