# agent-manager-hygiene: src/

<!-- wiki-index:start -->
Back to the [[doc/index/agent-manager-hygiene|repo map]].

## arch

- `src/arch-discovery-grounding-check.js` -- A Node.js module implementing a post-implementation grounding check for arch discovery candidate write-ups.
- `src/arch-discovery-grounding-check.test.js` -- The file contains Node.js tests for a function that checks if file paths and symbols in text drafts actually exist in a repository.
- `src/arch-import-grounding-check.js` -- The file contains JavaScript code implementing a post-implementation grounding check for arch_import candidates.
- `src/arch-import-grounding-check.test.js` -- The file contains Node.js tests for a grounding check module that validates file paths, symbols, and citation grounding.
- `src/arch-import-premise-check.js` -- A JavaScript module implementing premise verification for arch import candidates with deterministic checks and a small model fallback.
- `src/arch-import-premise-check.test.js` -- It tests computePremiseEvidence, checkCitations, checkUniformityClaim, hasCheckableClaim, and parsePremiseVerdict functions.
- `src/arch.js` -- It defines four architecture task sources with review guidance, helpers, and an arch discovery source function.
- `src/arch.test.js` -- The file contains JavaScript tests for arch task sources using fixtures and assertions.

## change

- `src/change-review-quote-check.js` -- Exports five functions for verifying that code quoted in a fix sketch exists in the post-change file.
- `src/change-review-quote-check.test.js` -- Unit tests for extractExistingCodeQuotes, verifyQuotedCode, describeUnverified, looksLikeCode, and postChangeLines functions.
- `src/change-review.js` -- A JavaScript module implementing diff-scoped correctness review of commits merged to main with batching and cursor management.
- `src/change-review.test.js` -- A JavaScript test file containing unit tests for a change review plugin using Node's test runner and real git repositories.

## deadcode

- `src/deadcode-prefilter.js` -- The file defines a dead code prefilter that decides whether to create or skip triage tasks based on caller evidence and a ledger.
- `src/deadcode-prefilter.test.js` -- It contains Node.js tests for a dead code prefilter module including classification, fingerprinting, and generator-level behavior tests.

## decompose

- `src/decompose-flask-blueprint.js` -- A JavaScript module that extracts Flask blueprints from Python source files using a Python helper script.
- `src/decompose-flask-blueprint.test.js` -- The file contains Node.js tests for Python Flask blueprint decomposition functions.
- `src/decompose-loop-autoroute.js` -- A watchdog that auto-routes stuck decompose-loop tasks to a file-decompose hub when the target is an oversized file.
- `src/decompose-loop-autoroute.test.js` -- The file contains JavaScript test code for a decompose-loop autoroute module.
- `src/decompose-move-determinism-backfill.js` -- A Node.js script that backfills a deterministicApply flag onto existing file-decompose move tasks by re-running static checks.
- `src/decompose-move-determinism-backfill.test.js` -- A Node.js test file verifying backfillDeterministicApply and isEligible functions with file fixtures.
- `src/decompose-node-module.js` -- It defines a CommonJS module extraction mechanism using three deterministic string operations on top-level function declarations.
- `src/decompose-node-module.test.js` -- The file contains JavaScript tests for a module decomposition tool, including test cases for require prelude splitting, extraction, and binding analysis.
- `src/decompose-one-pass.js` -- The file defines JavaScript functions for HTML file decomposition, script tag splicing, and validation checks.
- `src/decompose-one-pass.test.js` -- It tests buildOnePassGroupBChanges, spliceScriptTags, scriptTagFor, and planIsFullyMechanicalHtml.
- `src/decompose-python-module.js` -- It contains JavaScript code with a Python module decomposition function and related utilities.
- `src/decompose-python-module.test.js` -- A Node.js test file verifying Python module decomposition functions with assertions on extraction, lazy imports, and block conditions.
- `src/decompose-python-undefined-names.test.js` -- A Node.js test file that verifies the Python undefined names checker script.

## dependency

- `src/dependency-hygiene-scan.js` -- A JavaScript module that scans dependency manifests and source files to detect unused, missing, and duplicate dependencies.
- `src/dependency-hygiene-scan.test.js` -- The file contains JavaScript test cases for a dependency hygiene scanner using Node's test runner.

## deterministic

- `src/deterministic-recheck.js` -- It registers deterministic staleness-recheck rules for observability and performance reviews in agent-manager's registry.
- `src/deterministic-recheck.test.js` -- It contains JavaScript tests for deterministic staleness recheck functionality including observability and performance review rules.

## file

- `src/file-decompose-plan-pass.js` -- It defines a JavaScript module that decomposes large source files into module plans using deterministic and model-based grouping strategies.
- `src/file-decompose-plan-pass.test.js` -- It is a Node.js test file importing and testing multiple functions from a module.
- `src/file-decompose-to-hub.js` -- A Node.js module bridging file decomposition plans to a hub, with stacked model support, preflight validation, and kill switch.
- `src/file-decompose-to-hub.test.js` -- The file contains Node.js tests for a file decomposition feature with environment setup and assertions.
- `src/file-length-scan.js` -- It is a JavaScript module that scans source files for excessive line count and writes findings to a JSON file.
- `src/file-length-scan.test.js` -- A Node.js test file verifying file-length-scan.js functions including countLines, findLongFiles, maxFileLines, and writeFlags.

## flag

- `src/flag-inventory.js` -- Exports a function that categorizes flag-based review findings into statuses like waiting, queued, blocked, done, digest, suppressed, and stale.
- `src/flag-inventory.test.js` -- The file contains Node.js tests for a buildFlagInventory function with assertions on counts, ordering, and edge cases.
- `src/flag-store.js` -- Exports a reconcileFlags function that reconciles flag arrays with fresh findings, preserving original objects and handling suppressed findings.
- `src/flag-store.test.js` -- It contains Node.js tests for a reconcileFlags function that prunes stale flags, appends new ones, and handles suppression.

## function

- `src/function-length-grounding-check.js` -- The file defines a function length grounding check with deterministic and semantic verification.
- `src/function-length-grounding-check.test.js` -- A Node.js test file verifying a grounding check module's deterministic and model-assisted verdict parsing.
- `src/function-length-review.js` -- A JavaScript module implementing a two-stage function length review pipeline with scanning, suppression, and prompt assembly logic.
- `src/function-length-review.parse-errors.test.js` -- Two tests verifying that invalid JSON files are logged with their paths and error messages without throwing.
- `src/function-length-review.test.js` -- The file contains JavaScript tests for a function length review plugin, including helper functions and test cases for task generation and snippet handling.
- `src/function-length-scan.js` -- A JavaScript module that scans source files for functions exceeding a configurable line length threshold.
- `src/function-length-scan.test.js` -- Tests for function length scanning utilities including JS and Python function detection and project scanning.

## hot

- `src/hot-file-guard.js` -- It exports a function checking git log for recent commits and a configurable hot file days constant.
- `src/hot-file-guard.test.js` -- It tests fileHasRecentCommits behavior and HOT_FILE_DAYS configuration in hot-file-guard.js.

## hygiene

- `src/hygiene-family.js` -- It defines hygiene family configurations and a function to create family objects with optional candidate document support.
- `src/hygiene-family.test.js` -- It tests hygiene family registration, inventory collection, and core-driven registration flags.

## log

- `src/log-swallowed.js` -- A function that writes a single prefixed line to stderr containing context, file path, and error message.
- `src/log-swallowed.test.js` -- Tests verifying that the logging function writes exactly one prefixed line, omits file bodies, and handles errors.

## low

- `src/low-confidence-digest.js` -- It exports constants and functions for selecting low-confidence findings and parsing digest verdicts.
- `src/low-confidence-digest.test.js` -- It tests selectLowConfidenceBatch ordering and parseDigestVerdicts parsing, range filtering, and missing block handling.

## observability

- `src/observability-review.js` -- The file contains JavaScript code for an observability review plugin with configuration constants, utility functions, and module imports.
- `src/observability-review.test.js` -- It contains unit tests for nextObservabilityReviewTask with setup helpers and four test cases.
- `src/observability-scan-confidence.test.js` -- It defines test cases for classifyCatchConfidence and verifies a kill switch environment variable forces high confidence.
- `src/observability-scan.js` -- A JavaScript script detecting observability hygiene issues using heuristics and classifying silent catch blocks by confidence tier.
- `src/observability-scan.test.js` -- The file contains unit tests for observability-scan.js functions using node:test and fixture files.

## performance

- `src/performance-review.js` -- The file contains JavaScript code for a performance review plugin with configuration constants, helper functions, and prompt templates.
- `src/performance-review.test.js` -- It contains unit tests for nextPerformanceReviewTask covering null returns, triage tasks, duplicate prevention, and rescan intervals.
- `src/performance-scan.js` -- A JavaScript file containing a performance-hygiene scanner that detects synchronous I/O and sequential awaits in loops for both JS and Python code.
- `src/performance-scan.test.js` -- It contains unit tests for a performance scanner that checks JavaScript and Python code for anti-patterns.

## proactive

- `src/proactive-file-decompose-sweep.js` -- It defines a proactive file decomposition sweep with throttle caps, hot-file handling, and a kill switch.
- `src/proactive-file-decompose-sweep.test.js` -- The file contains JavaScript test cases for a proactive file decomposition sweep module.

## project

- `src/project-capabilities.js` -- It exports a function that detects available metrics and logging libraries from dependency manifests and returns a capability profile.
- `src/project-capabilities.test.js` -- It contains unit tests for a function that detects project metrics and logging dependencies.

## scan

- `src/scan-utils.js` -- It defines shared scanner utilities including source file listing, minification detection, line indexing, and brace body extraction.
- `src/scan-utils.test.js` -- It contains Node.js unit tests for functions including extractBraceBody, extractIndentedBlock, leadingWhitespace, listSourceFiles, isLikelyMinified, lineOfIndex, stripNonCode, isTestFile, and windowFromContent.

## silent

- `src/silent-catch-rules.js` -- It defines rules to classify silent catch blocks as keep, low, or dismiss based on try calls and catch body content.
- `src/silent-catch-rules.test.js` -- The file defines Node.js tests for classifySilentCatch and siteKey functions with assertions on tier values.

## strip

- `src/strip-strings-and-comments.js` -- A JavaScript function that strips strings and comments while preserving template literal interpolations.
- `src/strip-strings-and-comments.test.js` -- A Node.js test file that verifies the string and comment stripping function.

## suppression

- `src/suppression-store.js` -- A persistent false-positive suppression ledger for deterministic maintenance review sources.
- `src/suppression-store.test.js` -- The file contains Node.js tests for a suppression store module, covering recording, querying, and false positive handling.

## test

- `src/test-health-review.js` -- It exports a review function that processes test-health flags to create tasks or dismiss them based on suppression status.
- `src/test-health-scan.js` -- A JavaScript test-health scanner detecting skipped tests, assertion-free bodies, and unsandboxed resource references.

## todo

- `src/todo-aging-fix.js` -- It defines a fix function that deletes stale TODO comment lines from source files based on resolved findings.
- `src/todo-aging-review.js` -- A JavaScript module implementing fuzzy matching and entity extraction logic for reviewing stale TODO comments.
- `src/todo-aging-review.test.js` -- The file contains JavaScript test cases for functions that extract entities from TODO comments and check their existence in a codebase.
- `src/todo-aging-scan.js` -- A Node.js script scanning source files for stale TODO/FIXME/HACK/XXX comments using git blame date comparison.
- `src/todo-aging-scan.test.js` -- Unit tests for todo-aging-scan.js covering comment detection, git-blame aging, vendor skipping, and env override.

## triage

- `src/triage-gate.js` -- The file defines a triage gate that classifies findings as real, false positive, or uncertain using strict JSON responses.
- `src/triage-gate.test.js` -- It contains Node.js tests for triage-gate variants, including registration, parsing, prompt building, and queue behavior.
- `src/triage-sources.js` -- It registers performance_triage and observability_triage sources with their respective parent tasks and hygiene families.

## unused

- `src/unused-export-scan.js` -- A CommonJS/ES module unused-export scanner that collects real call sites for downstream triage.
- `src/unused-export-scan.test.js` -- A Node.js test file verifying ES/TS export extraction, CommonJS handling, and unused export detection logic.
- `src/unused-export.js` -- The file contains JavaScript code for dead code triage, including path resolution, symbol extraction, review guidance, and utility functions.
- `src/unused-export.test.js` -- The file contains Node.js tests for an unused export detection plugin, including setup helpers and assertions for task generation and apply behavior.

## other

- `src/cyclomatic-complexity-review.js` -- A Node.js module exporting a function that returns true if any path segment is exactly 'vendor'.
- `src/dedupe-call-sites.test.js` -- It tests that every call to applyArchDiscoveryCandidates in specified files passes dedupe: true.
- `src/env-scan.js` -- It is a Node.js script that scans source files for environment variable reads and compares them against .env.example and README documentation.
- `src/magic-literal-scan.js` -- A JavaScript module implementing a magic literal scanner that detects overused numeric and string literals in source files.
- `src/plugins-scan.js` -- It scans plugins.json for dead entries by checking if register paths exist on disk and if register files contain registerTaskSource calls.
- `src/python-stdlib-names.js` -- It exports a frozen array of Python standard library module names.
- `src/register.test.js` -- The file contains Node.js tests verifying register.js registration behavior, symlink checks, and source configuration assertions.
- `src/vendor-exclusion.js` -- Exports a function that checks if a path contains vendor, node_modules, .venv, or third_party segments.
<!-- wiki-index:end -->
