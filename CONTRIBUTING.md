# Contributing to MWAN3 Scheduler

## Branches and review

Keep main releasable. Start each change from a current main and use a short-lived branch. Use feat/weekday-editor for a feature, fix/sunday-rollover for a bug, docs/install for documentation or chore/sdk for tooling. Include the issue number when available. Use a draft pull request for incomplete work.

Use Conventional Commits, for example `fix(engine): handle Sunday rollover`. Keep changes focused and include a regression test for every bug. Explain the reason for unusual behavior in comments, especially week arithmetic, UCI transactions, permissions and failure handling. Use synthetic data in commits, screenshots, tests and logs.

Update the Unreleased section of CHANGELOG.md. Include the problem, test evidence, release impact and rollback instructions in the PR. Run the checks in [testing](docs/testing.md). Review the diff for secrets and unrelated files. Merge after checks and review, preferably with a conventional squash title. Never force-push main or move published tags.

## Version policy

Both packages ship together. Their Makefiles must agree. The APK builder reads the versions directly and rejects mismatches.

| Change | Example | Action |
| --- | --- | --- |
| Compatible bug fix | Wrong end time | 0.1.0 → 0.1.1 |
| Compatible feature | Holiday exceptions | 0.1.0 → 0.2.0 |
| Breaking change before 1.0 | New schedule schema | Bump minor and document migration |
| Breaking change after 1.0 | Remove an RPC | Bump major and document migration |
| Packaging only | Permission correction | Keep PKG_VERSION and increment PKG_RELEASE |
| Documentation only | Correct example | No package bump |

Use a breaking-change footer in commits that change compatibility. Reset PKG_RELEASE to 1 for new source versions. Batch unreleased work into the next version. The first preview targets 0.1.0-r1. An APK filename alone does not signify publication.

## Release checklist

1. Open a release PR updating both Makefiles, README examples and the dated changelog. Document required permissions, known limitations, upgrade and rollback.
2. Run CI and the lab checklist. Record hardware or VM, firmware, versions and results. Block publication on a failed test.
3. After merge, build from a clean main checkout of the reviewed commit. Verify both packages and SHA256SUMS. Retain the previous tested pair and a configuration backup.
4. Create an annotated tag such as `git tag -a v0.1.0 -m "MWAN3 Scheduler 0.1.0"`. Use v0.1.0-r2 for a packaging-only follow-up. Push only the intended tag after review.
5. Publish the matching APK pair and checksums with release notes. Mark simulation previews as pre-releases and disclose unsigned artifacts. Never replace published assets in place.
6. For a regression, branch from the affected tag if main has diverged. Test and release the patch, then carry the fix back to main through review.
