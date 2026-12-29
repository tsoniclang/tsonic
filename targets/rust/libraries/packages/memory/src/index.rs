#![allow(non_snake_case)]

use std::mem::MaybeUninit;
use tsonic_runtime::{Failure, fault};

// SAFETY contract on the native binding: a closed Plain type has no drop
// action, reference or invalid zero representation. No Copy bound follows.
// Initialize padding as well, before constructing even a transient &[T].
/// # Safety
/// T must accept all-zero storage and have no release obligations.
pub unsafe fn listMemory<T>(count: u32, _kind: u8) -> Result<Vec<T>, Failure> {
    let mut items = Vec::<T>::new();
    let n = count as usize;
    items.try_reserve_exact(n).map_err(|e| fault::from_native(e, "unfilled"))?;
    unsafe {
        items.as_mut_ptr().write_bytes(0, n);
        items.set_len(n);
    }
    Ok(items)
}

/// # Safety
/// As for listMemory. The binding instantiates N from the fixed result.
pub unsafe fn arrayMemory<T, const N: usize>(_count: u32, _kind: u8) -> [T; N] {
    unsafe { MaybeUninit::<[T; N]>::zeroed().assume_init() }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Pair(u16, [u8; 2]);

    #[test]
    fn fill_plain_without_copy() {
        let mut list = unsafe { listMemory::<Pair>(2, 0) }.unwrap();
        list[0] = Pair(1, [2, 3]);
        list[1] = Pair(4, [5, 6]);
        assert_eq!(list[0].0 + u16::from(list[1].1[0]), 6);
        let mut bytes = unsafe { arrayMemory::<u8, 2>(2, 1) };
        bytes[0] = 7;
        bytes[1] = 8;
        assert_eq!(bytes, [7, 8]);
        assert!(unsafe { listMemory::<u8>(0, 1) }.unwrap().is_empty());
        assert!(unsafe { arrayMemory::<u32, 0>(0, 0) }.is_empty());
    }
}
