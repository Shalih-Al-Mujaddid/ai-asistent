# Rey self-development architecture

## Current safe workflow

1. Groq can request a proposal through the Capability Registry. The proposal agent validates file names, extensions, sizes, duplicate paths, traversal, and reserved secret/dependency paths.
2. Proposal source is stored under Electron userData/development-workspace/proposals/, outside the application source tree.
3. A background job stores only a proposal ID and job metadata. At execution time the worker reads the proposal through the trusted agent and receives a bounded snapshot.
4. The worker is a separate Node/Electron child process. It checks JavaScript syntax with node --check and JSON with JSON.parse; it never evaluates proposal code. Markdown, HTML, and CSS are reported as skipped.
5. Job state and results are persisted to userData/development-workspace/background-jobs.json. Queued/running jobs are re-queued on the next app start. History is bounded.
6. The safe installer requires confirmation and writes only under userData/installed-features/features/. It creates a transaction backup, writes atomically, and supports guarded rollback.
7. Installed files remain inactive until the user separately approves activation. Only JSON manifests are loadable; they can call existing trusted capabilities through a fixed declarative workflow. JavaScript files remain inert.

## Cloud verification

GitHub Actions runs npm run verify on pushes to main and feature/**, pull requests to main, and manual workflow dispatch. Ubuntu and Windows runners validate the repository branch without using the user's laptop resources.

This is cloud CI for committed repository code. It is NOT yet a cloud execution service for private, uncommitted proposal contents. Sending a proposal to a cloud runner requires an authenticated private transport and a private workspace; the public repository must not be used as temporary storage for personal proposals or credentials. Until that is implemented, proposal syntax checks run locally in the isolated child worker.

## Security boundaries

- The model can call only capabilities registered by trusted application code.
- No arbitrary shell execution, package installation, .env edits, or source-root writes are exposed.
- Installation and rollback require explicit confirmation.
- The installer does not execute code and does not activate it.
- Do not treat Node child processes as a security sandbox for arbitrary code. Future behavioral tests must run in an isolated cloud environment with no production secrets, restricted network access, bounded CPU/memory/time, and disposable storage.
- Never automatically modify the main application, security policy, credential store, or permission system.
- Do not auto-merge changes into main.

## What remains before broader autonomous development

1. Authenticated private cloud workspace for proposal source transfer and isolated behavioral/security tests.
2. Test authoring and coverage requirements for each proposal, including negative and regression cases.
3. More comprehensive behavioral tests, including failure handling and multi-step workflow interruption.
4. Authenticated private cloud execution for behavioral/security tests before allowing proposals to contain executable source.
5. Health checks and versioned activation for future trusted native adapters. Current declarative workflows can be deactivated and reloaded, but do not provide arbitrary code activation.
6. End-to-end tests on a real Windows desktop for microphone, audio output, VRM rendering, browser control, and Windows automation.

A green GitHub Actions run means the checked-in application passed its automated repository tests on the listed CI operating systems. It does not prove real microphone/audio/device behavior or that arbitrary proposed features are safe.
