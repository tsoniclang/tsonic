use std::sync::atomic::{fence, Ordering};

pub fn byte_size<T>() -> u64 { std::mem::size_of::<T>() as u64 }
pub fn byte_alignment<T>() -> u64 { std::mem::align_of::<T>() as u64 }

pub fn fence_acquire() { fence(Ordering::Acquire); }
pub fn fence_release() { fence(Ordering::Release); }
pub fn fence_acquire_release() { fence(Ordering::AcqRel); }
pub fn fence_sequential() { fence(Ordering::SeqCst); }
