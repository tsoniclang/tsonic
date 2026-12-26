#![allow(non_snake_case)]

use std::{
    alloc::{Layout, alloc_zeroed},
    mem::MaybeUninit,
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
    if layout.size() == 0 {
        let mut items = Vec::new();
        // Empty or zero-sized elements require no storage. The binding
        // guarantees that the zero-sized type is inhabited and Plain.
        unsafe { items.set_len(n) }
        return Ok(items);
    }
    // A nonempty array layout uses the same global allocator as Vec.
    let data = unsafe { alloc_zeroed(layout) };
    if data.is_null() {
        return Err(Failure::new("Allocation failed".into(), "unfilled"));
    }
    // Every element is initialized by the zero-validity contract.
    // Transfer ownership once with the exact allocation capacity.
    Ok(unsafe { Vec::from_raw_parts(data.cast::<T>(), n, n) })
}

/// # Safety
/// As for listMemory. The binding instantiates N from the fixed result.
pub unsafe fn arrayMemory<T, const N: usize>(count: u32, _kind: u8) -> [T; N] {
    assert_eq!(count as usize, N, "fixed array extent differs from binding");
    unsafe { MaybeUninit::<[T; N]>::zeroed().assume_init() }
}
