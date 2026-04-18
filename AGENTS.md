# Repository Guidelines

## Project Structure & Module Organization
This repository is a lightweight prototype workspace for a gesture-controlled fruit-slicing/gameplay project.

- `src/` is reserved for application source code. Group runtime modules by responsibility, for example `src/gesture/`, `src/game/`, `src/ui/`, and `src/assets/`.
- `gesture-gameplay-ideas.md` contains gameplay and interaction design notes. Keep planning notes in Markdown at the repository root unless they become large enough to move into `docs/`.
- Add tests beside code or under a future `tests/` directory. Use names such as `gesture-detector.test.js` or `collision.spec.ts`.

## Build, Test, and Development Commands
No package manifest or build system is present yet. When adding one, document every script here and keep commands reproducible.

Recommended baseline for a web prototype:

```bash
npm install
npm run dev
npm run build
npm test
```

Use `npm run dev` for local browser testing, `npm run build` for production validation, and `npm test` for automated checks.

## Coding Style & Naming Conventions
Prefer small, single-purpose modules. Separate gesture recognition, game state, rendering, and input calibration.

- Use 2-space indentation for JavaScript, TypeScript, JSON, CSS, and Markdown.
- Use `camelCase` for variables and functions, `PascalCase` for classes/components, and `kebab-case` for asset and document filenames.
- Name gesture utilities by behavior, for example `detectPinch`, `trackIndexFinger`, or `calculateSwipeVelocity`.
- Keep camera permissions and MediaPipe setup isolated from game rules.

## Testing Guidelines
There is no test framework configured yet. When implementation begins, test pure logic first: collision detection, gesture thresholds, scoring, timers, and state transitions.

Use deterministic hand-landmark fixtures instead of live camera input in automated tests. Reserve manual browser testing for permission flows, latency, and visual feedback.

## Commit & Pull Request Guidelines
This checkout does not include Git metadata, so no existing commit convention can be inferred. Use concise Conventional Commit-style messages such as `feat: add fruit collision detection` or `fix: debounce pinch gesture`.

Pull requests should include a behavior summary, test results, and screenshots or screen recordings for visual gameplay changes. Link related issues or design notes.

## Security & Configuration Tips
Do not commit API keys, model credentials, or private camera recordings. Keep local configuration in ignored files such as `.env.local`. Camera features must handle denied permissions gracefully and avoid storing raw video unless required.

## Agent-Specific Instructions
Before making any requested file modification, first commit the current working changes when this directory is a Git repository. Then append the user's latest prompt verbatim to `prompt.md` before applying the requested edits. If Git metadata is unavailable, state that the pre-change commit cannot be performed and continue with the prompt log and requested change.
