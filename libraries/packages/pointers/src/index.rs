#![allow(non_snake_case)]

use std::alloc::{Layout, alloc, dealloc};
use std::ptr::NonNull;
use tsonic_runtime::{Failure, Text, fault};

#[repr(transparent)]
pub struct Pointer<T>(*mut T);

impl<T> Copy for Pointer<T> {}
impl<T> Clone for Pointer<T> {
    fn clone(&self) -> Self { *self }
}

impl<T> Pointer<T> {
    /// # Safety
    /// The displacement stays in the original allocation or one past it.
    pub unsafe fn offset(self, delta: i64) -> Self {
        Self(unsafe { self.0.offset(delta as isize) })
    }

    /// # Safety
    /// Read a live, aligned, initialized Plain element without a writer.
    pub unsafe fn read(self) -> T { unsafe { self.0.read() } }

    /// # Safety
    /// The caller owns exclusive access to a complete Plain element.
    pub unsafe fn write(self, value: T) { unsafe { self.0.write(value) } }
}

pub fn pointer<T>(source: &mut [T]) -> Pointer<T> {
    Pointer(source.as_mut_ptr())
}

pub fn heapAllocate<T>(count: u32) -> Result<Pointer<T>, Failure> {
    let layout = Layout::array::<T>(count as usize)
        .map_err(|e| fault::from_native(e, "heapAllocate"))?;
    if layout.size() == 0 {
        return Ok(Pointer(NonNull::dangling().as_ptr()));
    }
    let block = unsafe { alloc(layout) };
    if block.is_null() {
        return Err(Failure::new(Text::literal("Allocation failed"), "heapAllocate"));
    }
    Ok(Pointer(block.cast()))
}

/// # Safety
/// Return a live heapAllocate block exactly once with its original count.
pub unsafe fn freeBlock<T>(first: Pointer<T>, count: u32) {
    let layout = Layout::array::<T>(count as usize).expect("original allocation layout");
    if layout.size() != 0 {
        unsafe { dealloc(first.0.cast(), layout) };
    }
}

/// # Safety
/// The source prefix is initialized. The destination is disjoint and writable.
/// Both pointers are aligned and valid for count Plain elements.
pub unsafe fn copyPrefix<T>(target: Pointer<T>, source: Pointer<T>, count: u32) {
    unsafe { source.0.copy_to_nonoverlapping(target.0, count as usize) };
}

/// # Safety
/// The owner keeps this initialized prefix alive and unchanged for 'a.
pub unsafe fn view<'a, T>(first: Pointer<T>, count: u32) -> &'a [T] {
    unsafe { std::slice::from_raw_parts(first.0, count as usize) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn interior_offset() {
        let mut source = [10, 20, 30];
        let base = pointer(&mut source[1..]);
        unsafe {
            let last = base.offset(1);
            last.write(42);
            assert_eq!(last.offset(-1).read(), 20);
        }
        assert_eq!(source, [10, 20, 42]);
    }

    #[test]
    fn move_prefix_and_free_original_size() {
        unsafe {
            let empty = heapAllocate::<u64>(0).unwrap();
            assert!(view(empty, 0).is_empty());
            freeBlock(empty, 0);
            let old = heapAllocate(2).unwrap();
            old.write([1, 2]);
            let next = heapAllocate(4).unwrap();
            copyPrefix(next, old, 1);
            freeBlock(old, 2);
            assert_eq!(view(next, 1), &[[1, 2]]);
            freeBlock(next, 4);
        }
    }
}
