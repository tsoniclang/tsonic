#![allow(non_snake_case)]

use std::alloc::{Layout, alloc, dealloc};
use std::ptr::NonNull;
use tsonic_runtime::{Failure, Text, fault};

#[repr(transparent)]
pub struct Pointer<T>(*mut T);

impl<T> PartialEq for Pointer<T> {
    fn eq(&self, other: &Self) -> bool {
        self.0 == other.0
    }
}
impl<T> Eq for Pointer<T> {}
impl<T> Copy for Pointer<T> {}
impl<T> Clone for Pointer<T> {
    fn clone(&self) -> Self {
        *self
    }
}

impl<T> Pointer<T> {
    /// # Safety
    /// The displacement stays in the original allocation or one past it.
    pub unsafe fn offset(&self, delta: i64) -> Self {
        Self(unsafe { self.0.offset(delta as isize) })
    }

    /// # Safety
    /// Read a live, aligned, initialized Plain element without a writer.
    pub unsafe fn read(&self) -> T {
        unsafe { self.0.read() }
    }

    /// # Safety
    /// The caller owns exclusive access to a complete Plain element.
    /// Plain values can be copied bitwise and have no destructor.
    pub unsafe fn write(&self, value: &T) {
        unsafe { self.0.write(std::ptr::read(value)) }
    }
}

pub fn pointer<T>(source: &mut [T]) -> Pointer<T> {
    Pointer(source.as_mut_ptr())
}

pub fn heapAllocate<T>(count: u32) -> Result<Pointer<T>, Failure> {
    let layout =
        Layout::array::<T>(count as usize).map_err(|e| fault::from_native(e, "heapAllocate"))?;
    if layout.size() == 0 {
        return Ok(Pointer(NonNull::dangling().as_ptr()));
    }
    // Layout is nonempty and the returned block is checked before use.
    let block = unsafe { alloc(layout) };
    if block.is_null() {
        return Err(Failure::new(
            Text::literal("Allocation failed"),
            "heapAllocate",
        ));
    }
    Ok(Pointer(block.cast()))
}

/// # Safety
/// Return a live heapAllocate block exactly once with its original count.
pub unsafe fn freeBlock<T>(first: &Pointer<T>, count: u32) {
    let layout = Layout::array::<T>(count as usize).expect("original allocation layout");
    if layout.size() != 0 {
        unsafe { dealloc(first.0.cast(), layout) };
    }
}

/// # Safety
/// The source prefix is initialized. The destination is disjoint and writable.
/// Both pointers are aligned and valid for count Plain elements.
pub unsafe fn copyPrefix<T>(target: &Pointer<T>, source: &Pointer<T>, count: u32) {
    unsafe { source.0.copy_to_nonoverlapping(target.0, count as usize) };
}

/// # Safety
/// The owner keeps this initialized prefix alive and unchanged for the returned loan.
pub unsafe fn view<T>(first: &Pointer<T>, count: u32) -> &[T] {
    unsafe { std::slice::from_raw_parts(first.0, count as usize) }
}

/// # Safety
/// The owner grants exclusive access to the initialized range for the
/// returned loan. start and count are in elements of this allocation.
pub unsafe fn edit<T>(first: &mut Pointer<T>, start: u32, count: u32) -> &mut [T] {
    unsafe { std::slice::from_raw_parts_mut(first.0.add(start as usize), count as usize) }
}
