# Conventions

Check that collaborators can read and extend the change without misreading it or relearning local habits.

A convention gap requires evidence: a written guide (contributing guide, style guide, glossary, ADR), configured lint/format rules, or at least two sibling examples in the same package or module with no counterexamples. When siblings disagree, there is no convention. Personal preference, a rule from another codebase, or a single example is not a gap. Where a configured formatter or linter covers a rule, run it and report its output instead of checking by hand.

- **Naming.** A name that contradicts what the code does is a gap even without sibling evidence once traced (a getter that writes, a mutating predicate, a count named like an ID, a value missing its siblings' unit). Otherwise, follow nearby casing, prefixes, abbreviations, and domain terms, keeping one name per concept.
- **Code conventions.** Place new code where siblings put the same kind of thing and follow their idioms for error wrapping/messages, config access, dependency wiring, import order, and test structure/fixtures.
- **Comments and documentation.** A comment or doc that contradicts the code is a gap, including one describing replaced behavior. Require doc comments only where the repo's guide or linter requires them.
- **PR and commit text.** Match the repo's stated or dominant commit format and PR template; a PR body claiming behavior, tests, or rollout steps the diff lacks is a gap. Skip for working-tree or staged-only reviews.

## Reporting

Report under "Production-readiness gaps" with the label `convention`. When a probe shows the gap causes a defect (for example, a caller acts on a misleading name), report it as a confirmed finding instead.
