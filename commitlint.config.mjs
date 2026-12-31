// Enforces Conventional Commits so `semantic-release` can derive versions.
// Allowed types below map to releases: `feat` -> minor, `fix`/`perf` -> patch,
// a `!` suffix or `BREAKING CHANGE:` footer -> major. Other types are
// non-release (chore, docs, style, refactor, test, build, ci, revert).
export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "body-max-line-length": [0, "always"], // allow long lines in commit bodies (e.g. release notes)
  },
};
