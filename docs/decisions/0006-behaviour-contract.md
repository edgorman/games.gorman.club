# 6. The behaviour contract

## Context

Business rules left in prose, code and test names can't be reviewed in one place, and an agent can change one without anybody noticing.

## Decision

- **Business rules are Gherkin scenarios** in `services/<service>/features/*.feature`, one file per area, run by that service's own tests. The owner reviews the scenarios; agents write the code beneath them.
  - A rule goes in the service that enforces it.
  - Each `Rule:` is one sentence with an ID (`INDEXING-1`) that issues, pull requests and comments can cite. The reason goes below it when it isn't obvious.
  - Scenarios describe what a person or caller sees. How it is achieved stays in these records.
- **[QuickPickle](https://github.com/dnotes/quickpickle) runs them**, as a Vitest plugin. The step definitions are in `features/steps.ts`. The backend's run in [godog](https://github.com/cucumber/godog), with its steps in `internal/service/features_test.go`.
- **Every scenario runs.** An undefined step or a file that doesn't parse fails, and no tag skips a scenario: QuickPickle's `@skip`, `@todo` and similar tags are turned off in `vite.config.ts`, because adding one would get past the check below.
- **Changing a rule is marked.** The required `behaviour-change` check fails when a pull request edits or removes a line in any `services/*/features` or in the backend's steps, unless its body has a `Behaviour-Change:` line saying which rule changes and why. Adding lines is free, and so is realigning a table.
  - It makes a change visible, not impossible: agents open pull requests as the owner and can write the line themselves. They ask first. The folders also need a code owner's approval ([3](0003-ci.md)).
  - It doesn't notice a line added inside an existing scenario, or a rule broken in code that no scenario covers.
- **Prose specification frameworks aren't used** (OpenSpec, Spec Kit). Nothing checks their specifications against the code.

## Consequences

- A feature with a new rule starts with its scenario, agreed before the code is written (the `implement-issue` skill).
- A new kind of step needs a definition.
