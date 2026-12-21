# Lean proofs

## Trigger and scope

Apply to the changed and affected flows only, never as a whole-repository hunt, and only after defect checks are covered. Look for an optimization whose equivalence to the reviewed code can be stated over pure, total logic: an algebraic simplification, a loop replaced by a closed form or a single pass, a redundant check, pass, or query removed, a guard reordered, or a data structure swapped behind the same contract. Lean also fits a small invariant over an [implicit state machine](testing.md#implicit-state-machines) transition table. Skip logic whose behavior depends on I/O, time, concurrency, or external services unless that part can be cut away and the remaining logic still carries the claim.

Lean is optional. If the `lean` executable is unavailable, record the proof as not run; do not install it without approval. Prefer one file checked with `lean <file>.lean` under `.work/`, using only the core library and its bundled `Std`. Library packages such as Mathlib, or any `lake` dependency fetch, are downloads that need approval.

## Procedure

1. Model the original and the optimized version as Lean definitions, each structurally close to its source. Record the source location each definition models and every place the model diverges from it: fixed-width integers modeled as `Nat` or `Int` (use `BitVec n` or `UIntN` to keep overflow), floating point, string and Unicode semantics, mutation and aliasing, exceptions and early returns, null, map and set ordering, and concurrency.
2. State equivalence for every input the real callers can pass: quantify over the modeled domain and make each caller invariant an explicit hypothesis. Prove it with core tactics such as `induction`, `cases`, `simp`, `omega`, `decide`, or, for `BitVec n` and `UIntN` goals, `bv_decide` (`import Std.Tactic.BVDecide`).
3. Bridge model and code with a differential test of the real original and optimized implementations over representative and boundary inputs. Run the original side from a pristine copy, as [Testing and executable evidence](testing.md#build-temporary-tests-without-changing-the-repository) describes.
4. Show the gain with a benchmark under the nonfunctional evidence rules in [Testing and executable evidence](testing.md#nonfunctional-evidence). Equivalence alone does not show that the new version is faster.

## Verification

- `lean` exits 0 for a proof that uses `sorry`, with only a warning. Add `#print axioms <theorem>` and accept the proof only when the list is limited to `propext`, `Classical.choice`, and `Quot.sound`. Reject `sorryAx`. Any other axiom, such as the one `native_decide` adds, trusts compiled code rather than the kernel; say so in the report.
- Mutate the optimized model (an off-by-one boundary, a dropped case, a swapped operand) and confirm the proof then fails. A proof that survives the mutation does not constrain the behavior it claims.
- Check that the theorem says what the report claims. A hypothesis no input satisfies, or a domain narrower than the real callers', makes the proof vacuous.

## Limits

A proof covers the model, not the code. It establishes nothing about the divergences the model leaves out, and the differential test covers only the inputs it runs. Report the model-to-code mapping and its divergences with the proof. Without the differential test and the benchmark, the optimization is not reportable.
