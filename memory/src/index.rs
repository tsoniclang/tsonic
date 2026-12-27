#![allow(non_snake_case)]

use std::{
    alloc::{Layout, alloc_zeroed},
    ptr::NonNull,
};
use tsonic_runtime::{Failure, fault};

// SAFETY contract on the native binding: a closed Plain type has no drop
// action, reference or invalid zero representation. No Copy bound follows.
// Initialize padding as well, before constructing even a transient &[T].
/// # Safety
/// T must accept all-zero storage and have no release obligations.
pub unsafe fn listMemory<T>(count: u32, _kind: u8) -> Result<Vec<T>, Failure> {
    let n = count as usize;
    let layout = Layout::array::<T>(n).map_err(|e| fault::from_native(e, "unfilled"))?;
    let data = if layout.size() == 0 {
        NonNull::<T>::dangling().as_ptr()
    } else {
        // This nonempty layout uses the same global allocator as Vec.
        let block = unsafe { alloc_zeroed(layout) };
        if block.is_null() {
            return Err(Failure::new("Allocation failed".into(), "unfilled"));
        }
        block.cast()
    };
    // Plain accepts zero bits. The extent matches the allocation or needs no bytes.
    Ok(unsafe { Vec::from_raw_parts(data, n, n) })
}
/// # Safety
/// As for listMemory. The binding instantiates N from the fixed result.
pub unsafe fn arrayMemory<T, const N: usize>(count: u32, _kind: u8) -> [T; N] {
    assert_eq!(count as usize, N, "fixed array extent differs from binding");
    unsafe { std::mem::zeroed() }
}
