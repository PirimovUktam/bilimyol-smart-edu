# W6-B2 CI Runner Validation Trigger

This branch exists only to trigger the repository's pull_request CI workflow using the W6-B2 base branch workflow definition.

Target validation:
- Run the W6-B2 workflow as defined on `fix/wave-6-b2-apple-platform-readiness`.
- Confirm the `mobile-ios-build` job executes on `macos-latest`.
- Confirm Android release-bundle and all Web, Edge, Supabase, and Flutter regression jobs.

Safety:
- This is a CI-only draft pull request.
- Do not merge this branch.
- Do not deploy to production.
- Do not apply migrations to staging or production.
- Apple Developer signing and production Android release signing credentials remain unavailable; do not fabricate credentials.

The application code under test is inherited unchanged from W6-B2.