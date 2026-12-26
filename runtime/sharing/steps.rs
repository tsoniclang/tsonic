use crate::{Failure, Release, TryRelease, remember};
use std::mem::ManuallyDrop;

/// # Safety
/// Each implementation owns the complete value at the given address.
/// Consume it exactly once, either directly or by queuing disjoint parts.
/// All queued addresses must remain valid until their actions have run.
pub unsafe trait Step: Sized {
    /// # Safety
    /// The pointer is the sole remaining owner of initialized Self.
    unsafe fn step(at: *mut Self, steps: &mut Steps) -> Result<(), Failure>;
}

struct Work {
    at: *mut (),
    next: usize,
    run: unsafe fn(*mut (), usize, &mut Steps) -> Result<(), Failure>,
}

pub struct Steps(Vec<Work>);

unsafe fn visit<T: Step>(at: *mut (), _: usize, steps: &mut Steps) -> Result<(), Failure> {
    unsafe { T::step(at.cast(), steps) }
}

unsafe fn release<T: Release>(at: *mut (), _: usize, _: &mut Steps) -> Result<(), Failure> {
    unsafe { at.cast::<T>().read() }.release();
    Ok(())
}

unsafe fn attempt<T: TryRelease>(at: *mut (), _: usize, _: &mut Steps) -> Result<(), Failure> {
    unsafe { at.cast::<T>().read() }.try_release()
}

unsafe fn native<T>(at: *mut (), _: usize, _: &mut Steps) -> Result<(), Failure> {
    unsafe { at.cast::<T>().drop_in_place() };
    Ok(())
}

impl Steps {
    /// # Safety
    /// Transfer the sole owner of a stable initialized value to this walk.
    pub unsafe fn visit<T: Step>(&mut self, at: *mut T) {
        self.0.push(Work { at: at.cast(), next: 0, run: visit::<T> });
    }

    /// # Safety
    /// As for visit. The child belongs to a different release group.
    pub unsafe fn release<T: Release>(&mut self, at: *mut T) {
        self.0.push(Work { at: at.cast(), next: 0, run: release::<T> });
    }

    /// # Safety
    /// As for release. The child may fail.
    pub unsafe fn attempt<T: TryRelease>(&mut self, at: *mut T) {
        self.0.push(Work { at: at.cast(), next: 0, run: attempt::<T> });
    }

    /// # Safety
    /// As for visit. This value owes only native storage destruction.
    pub unsafe fn native<T>(&mut self, at: *mut T) {
        if std::mem::needs_drop::<T>() {
            self.0.push(Work { at: at.cast(), next: 0, run: native::<T> });
        }
    }
}

pub fn release_steps<T: Step>(value: T) -> Result<(), Failure> {
    let mut value = ManuallyDrop::new(value);
    let mut steps = Steps(Vec::new());
    let mut pending = unsafe { T::step(&raw mut *value, &mut steps) };
    while let Some(work) = steps.0.pop() {
        let result = unsafe { (work.run)(work.at, work.next, &mut steps) };
        remember(&mut pending, result);
    }
    pending
}

unsafe impl<T: Step> Step for Option<T> {
    unsafe fn step(at: *mut Self, steps: &mut Steps) -> Result<(), Failure> {
        if let Some(item) = unsafe { &mut *at } {
            unsafe { steps.visit(item) };
        }
        Ok(())
    }
}

// Retain one cursor for a whole sequence of elements, even for a wide array.
unsafe fn elements<T: Step>(at: *mut (), next: usize, steps: &mut Steps) -> Result<(), Failure> {
    if next > 1 {
        steps.0.push(Work { at, next: next - 1, run: elements::<T> });
    }
    if next != 0 {
        unsafe { steps.visit(at.cast::<T>().add(next - 1)) };
    }
    Ok(())
}

unsafe impl<T: Step, const N: usize> Step for [T; N] {
    unsafe fn step(at: *mut Self, steps: &mut Steps) -> Result<(), Failure> {
        unsafe { elements::<T>(at.cast(), N, steps) }
    }
}

unsafe impl<T: Step> Step for Vec<T> {
    unsafe fn step(at: *mut Self, steps: &mut Steps) -> Result<(), Failure> {
        let items = unsafe { &mut *at };
        let len = items.len();
        unsafe { items.set_len(0) };
        let base = items.as_mut_ptr();
        unsafe {
            steps.native(at);
            elements::<T>(base.cast(), len, steps)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Block;

    struct Link {
        counter: *mut usize,
        next: Option<Block<Link>>,
    }

    unsafe impl Step for Link {
        unsafe fn step(at: *mut Self, steps: &mut Steps) -> Result<(), Failure> {
            unsafe {
                *(*at).counter += 1;
                steps.visit(&raw mut (*at).next);
            }
            Ok(())
        }
    }

    #[test]
    fn deep_chain_in_a_list() {
        let mut visited = 0;
        let mut next = None;
        for _ in 0..1_000_000 {
            next = Some(Block::new(Link { counter: &raw mut visited, next }));
        }
        release_steps(vec![next]).unwrap();
        assert_eq!(visited, 1_000_000);
    }
}
