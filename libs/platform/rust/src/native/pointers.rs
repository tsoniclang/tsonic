use std::alloc::{Layout, alloc, dealloc};
use std::io::{self, ErrorKind};
use std::ptr::NonNull;
use std::{ptr, slice};

pub type Pointer<T> = NonNull<T>;

pub fn read_address<T>(source: &[T]) -> Pointer<T> { NonNull::from(source).cast() }
pub fn address<T>(source: &mut [T]) -> Pointer<T> { NonNull::from(source).cast() }

pub fn heap_allocate<T>(count: u32) -> io::Result<Pointer<T>> {
    let layout = Layout::array::<T>(count as usize).map_err(|_| ErrorKind::InvalidInput)?;
    if layout.size() == 0 { return Ok(NonNull::dangling()); }
    // SAFETY: checked nonzero array layout. No reference to an element is made.
    let memory = unsafe { alloc(layout) };
    NonNull::new(memory.cast()).ok_or_else(|| ErrorKind::OutOfMemory.into())
}

/// # Safety
/// Return the original allocation once with its exact type and count.
pub unsafe fn free_block<T>(first: Pointer<T>, count: u32) {
    let layout = Layout::array::<T>(count as usize).unwrap();
    if layout.size() != 0 {
        // SAFETY: caller provides the original address and allocation layout.
        unsafe { dealloc(first.as_ptr().cast(), layout) };
    }
}

/// # Safety
/// The live disjoint ranges fit count and the source holds initialized plain values.
pub unsafe fn copy_prefix<T: Copy>(target: Pointer<T>, source: Pointer<T>, count: u32) {
    // SAFETY: the raw contract gives disjoint readable and writable ranges.
    unsafe { ptr::copy_nonoverlapping(source.as_ptr(), target.as_ptr(), count as usize) };
}

/// # Safety
/// The complete initialized slice stays live and unchanged throughout the loan.
pub unsafe fn view<T>(first: &Pointer<T>, count: u32) -> &[T] {
    // SAFETY: the checked grant is bounded by the input loan.
    unsafe { slice::from_raw_parts(first.as_ptr(), count as usize) }
}

/// # Safety
/// The complete initialized slice stays live and exclusive throughout the loan.
pub unsafe fn edit<T>(first: &mut Pointer<T>, count: u32) -> &mut [T] {
    // SAFETY: the caller excludes access through any other pointer to this range.
    unsafe { slice::from_raw_parts_mut(first.as_ptr(), count as usize) }
}
