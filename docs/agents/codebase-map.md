# Codebase Map

Where each file of agent-manager-hygiene is, and what it is for. Written once by the wiki index from git's file list; add or correct
rows by hand. The last column of each table, Context, holds wiki links only.

## Section 1 — root folder

| File | What it is for | Context |
|---|---|---|
| `.gitignore` | Excludes node_modules, package-lock.json, and all log files from version control. | [[doc/index/agent-manager-hygiene-root]] |
| `README.md` | A README documenting a hygiene plugin that reviews code quality for an agent-manager pipeline. | [[doc/index/agent-manager-hygiene-root]] |
| `package.json` | A package.json defining a private MIT-licensed Node project with agent-manager dependency, test script, and Node 22.5.0 engine requirement. | [[doc/index/agent-manager-hygiene-root]] |
| `plugins.json` | A JSON array of six plugin objects, each with a name and registerPath property. | [[doc/index/agent-manager-hygiene-root]] |
| `register.js` | It registers hygiene task sources and requires decompose modules for agent-manager. | [[doc/index/agent-manager-hygiene-root]] |

## Section 2 — `Docs/`

| File | What it is for | Context |
|---|---|---|
| `Docs/ARCH_REVIEW_CANDIDATES.md` | The file lists three architecture review candidates with problems, solutions, and benefits. | [[doc/index/agent-manager-hygiene-docs]] |
| `Docs/FUNCTION_LENGTH_CANDIDATES.md` | The file lists function length decomposition candidates with a code snippet for a fileHub function. | [[doc/index/agent-manager-hygiene-docs]] |
| `Docs/OBSERVABILITY_FIX_CANDIDATES.md` | The file lists three observability fix candidates for src/arch.js with problems, solutions, and benefits. | [[doc/index/agent-manager-hygiene-docs]] |
| `Docs/PERFORMANCE_FIX_CANDIDATES.md` | The file lists four performance fix candidates involving replacing synchronous file I/O with asynchronous parallelization. | [[doc/index/agent-manager-hygiene-docs]] |

## Section 3 — `docs/`

| File | What it is for | Context |
|---|---|---|
| `docs/DECOMPOSE_CYCLE.md` | It describes a plan to move file-level decomposition logic from agent-manager core into this plugin across function, file, and repo scales. | [[doc/index/agent-manager-hygiene-docs-2]] |
| `docs/HUB_TASKS.md` | The file describes hub task shapes and extraction requirements for a plugin, including registration flags, candidate-doc formats, and queue-state classification. | [[doc/index/agent-manager-hygiene-docs-2]] |
| `docs/TRIAGE_REPLAY_2026-10-21.md` | A triage gate replay report showing performance and observability review metrics with false positive reasons. | [[doc/index/agent-manager-hygiene-docs-2]] |

## Section 4 — `fixtures/dependency-hygiene-scan/t3-minified/`

| File | What it is for | Context |
|---|---|---|
| `fixtures/dependency-hygiene-scan/t3-minified/package.json` | The file contains a JSON object with a name field set to t3-minified-project. | [[doc/index/agent-manager-hygiene-fixtures-dependency-hygiene-scan-t3-minified]] |

## Section 5 — `fixtures/dependency-hygiene-scan/t3-minified/src/`

| File | What it is for | Context |
|---|---|---|
| `fixtures/dependency-hygiene-scan/t3-minified/src/bundle.min.js` | A function x containing a single long string of repeated a characters. | [[doc/index/agent-manager-hygiene-fixtures-dependency-hygiene-scan-t3-minified-src]] |

## Section 6 — `fixtures/dependency-hygiene-scan/t4-vendored/`

| File | What it is for | Context |
|---|---|---|
| `fixtures/dependency-hygiene-scan/t4-vendored/package.json` | The file contains a JSON object with a name field set to t4-vendored-project. | [[doc/index/agent-manager-hygiene-fixtures-dependency-hygiene-scan-t4-vendored]] |

## Section 7 — `fixtures/dependency-hygiene-scan/t4-vendored/src/`

| File | What it is for | Context |
|---|---|---|
| `fixtures/dependency-hygiene-scan/t4-vendored/src/app.js` | The file contains a single console.log statement that prints the string hi. | [[doc/index/agent-manager-hygiene-fixtures-dependency-hygiene-scan-t4-vendored-src]] |

## Section 8 — `fixtures/dependency-hygiene-scan/t4-vendored/static/vendor/`

| File | What it is for | Context |
|---|---|---|
| `fixtures/dependency-hygiene-scan/t4-vendored/static/vendor/lib.js` | It declares a variable lib assigned to the result of requiring some-vendored-dep. | [[doc/index/agent-manager-hygiene-fixtures-dependency-hygiene-scan-t4-vendored-static-vendor]] |

## Section 9 — `fixtures/dependency-hygiene-scan/t5-dedup-suppression/`

| File | What it is for | Context |
|---|---|---|
| `fixtures/dependency-hygiene-scan/t5-dedup-suppression/package.json` | It defines a project with bar 1.0.0 as a dependency and bar 2.0.0 as a devDependency. | [[doc/index/agent-manager-hygiene-fixtures-dependency-hygiene-scan-t5-dedup-suppression]] |

## Section 10 — `fixtures/dependency-hygiene-scan/t5-dedup-suppression/src/`

| File | What it is for | Context |
|---|---|---|
| `fixtures/dependency-hygiene-scan/t5-dedup-suppression/src/app.js` | The file contains a single console.log statement that prints the string no deps here. | [[doc/index/agent-manager-hygiene-fixtures-dependency-hygiene-scan-t5-dedup-suppression-src]] |

## Section 11 — `fixtures/dependency-hygiene-scan/unused-duplicate/`

| File | What it is for | Context |
|---|---|---|
| `fixtures/dependency-hygiene-scan/unused-duplicate/package.json` | It defines a package named unused-duplicate-fixture with foo 1.0.0 in dependencies and foo 2.0.0 in devDependencies. | [[doc/index/agent-manager-hygiene-fixtures-dependency-hygiene-scan-unused-duplicate]] |

## Section 12 — `fixtures/dependency-hygiene-scan/unused-duplicate/src/`

| File | What it is for | Context |
|---|---|---|
| `fixtures/dependency-hygiene-scan/unused-duplicate/src/app.js` | The file contains a console.log statement that prints the string no deps here. | [[doc/index/agent-manager-hygiene-fixtures-dependency-hygiene-scan-unused-duplicate-src]] |

## Section 13 — `fixtures/dependency-hygiene-scan/vendored-missing/`

| File | What it is for | Context |
|---|---|---|
| `fixtures/dependency-hygiene-scan/vendored-missing/package.json` | The file defines a package named vendored-missing-fixture with a dependency on lodash version 4.17.21. | [[doc/index/agent-manager-hygiene-fixtures-dependency-hygiene-scan-vendored-missing]] |

## Section 14 — `fixtures/dependency-hygiene-scan/vendored-missing/src/`

| File | What it is for | Context |
|---|---|---|
| `fixtures/dependency-hygiene-scan/vendored-missing/src/app.js` | It imports x from left-pad and logs it. | [[doc/index/agent-manager-hygiene-fixtures-dependency-hygiene-scan-vendored-missing-src]] |

## Section 15 — `scripts/`

| File | What it is for | Context |
|---|---|---|
| `scripts/decompose-blueprint-extract.py` | A Python script that extracts Flask view functions into a new blueprint module and outputs JSON. | [[doc/index/agent-manager-hygiene-scripts]] |
| `scripts/decompose-plan-check.py` | A Python script that statically analyzes a source file to check symbol definitions, external references, and cross-module dependencies. | [[doc/index/agent-manager-hygiene-scripts]] |
| `scripts/decompose-python-module-extract.py` | A Python script that extracts module-level functions from a source file and outputs JSON with the new file content and reduced source. | [[doc/index/agent-manager-hygiene-scripts]] |
| `scripts/backfill-inconclusive-suppressions.js` | A Node script that replays completed review tasks to backfill suppression attempt counts and promote suppressed items. | [[doc/index/agent-manager-hygiene-scripts]] |
| `scripts/replay-deadcode-prefilter.js` | Replays a dead-code prefilter against historical triage outcomes to count wrongly dismissed dead symbols. | [[doc/index/agent-manager-hygiene-scripts]] |
| `scripts/report-deadcode-prefilter.js` | A Node.js script that compares dead-code pre-filter predictions against triage outcomes and reports readiness to enable the feature. | [[doc/index/agent-manager-hygiene-scripts]] |
| `scripts/triage-replay.js` | A Node script that replays recorded tasks through a triage gate using Ollama and writes a JSON report. | [[doc/index/agent-manager-hygiene-scripts]] |

## Section 16 — `src/`

| File | What it is for | Context |
|---|---|---|
| `src/arch-discovery-grounding-check.js` | A Node.js module implementing a post-implementation grounding check for arch discovery candidate write-ups. | [[doc/index/agent-manager-hygiene-src]] |
| `src/arch-discovery-grounding-check.test.js` | The file contains Node.js tests for a function that checks if file paths and symbols in text drafts actually exist in a repository. | [[doc/index/agent-manager-hygiene-src]] |
| `src/arch-import-grounding-check.js` | The file contains JavaScript code implementing a post-implementation grounding check for arch_import candidates. | [[doc/index/agent-manager-hygiene-src]] |
| `src/arch-import-grounding-check.test.js` | The file contains Node.js tests for a grounding check module that validates file paths, symbols, and citation grounding. | [[doc/index/agent-manager-hygiene-src]] |
| `src/arch-import-premise-check.js` | A JavaScript module implementing premise verification for arch import candidates with deterministic checks and a small model fallback. | [[doc/index/agent-manager-hygiene-src]] |
| `src/arch-import-premise-check.test.js` | It tests computePremiseEvidence, checkCitations, checkUniformityClaim, hasCheckableClaim, and parsePremiseVerdict functions. | [[doc/index/agent-manager-hygiene-src]] |
| `src/arch.js` | It defines four architecture task sources with review guidance, prompts, and deterministic apply functions. | [[doc/index/agent-manager-hygiene-src]] |
| `src/arch.test.js` | A Node.js test file defining fixtures and assertions for arch task source functions. | [[doc/index/agent-manager-hygiene-src]] |
| `src/change-review-quote-check.js` | Exports five functions for verifying that code quoted in a fix sketch exists in the post-change file. | [[doc/index/agent-manager-hygiene-src]] |
| `src/change-review-quote-check.test.js` | Unit tests for extractExistingCodeQuotes, verifyQuotedCode, describeUnverified, looksLikeCode, and postChangeLines functions. | [[doc/index/agent-manager-hygiene-src]] |
| `src/change-review.js` | A JavaScript module implementing diff-scoped correctness review of commits merged to main with batching and cursor management. | [[doc/index/agent-manager-hygiene-src]] |
| `src/change-review.test.js` | A JavaScript test file containing unit tests for a change review plugin using Node's test runner and real git repositories. | [[doc/index/agent-manager-hygiene-src]] |
| `src/deadcode-prefilter.js` | The file defines a dead code prefilter that decides whether to create or skip triage tasks based on caller evidence and a ledger. | [[doc/index/agent-manager-hygiene-src]] |
| `src/deadcode-prefilter.test.js` | It contains Node.js tests for a dead code prefilter module including classification, fingerprinting, and generator-level behavior tests. | [[doc/index/agent-manager-hygiene-src]] |
| `src/decompose-flask-blueprint.js` | A JavaScript module that extracts Flask blueprints from Python source files using a Python helper script. | [[doc/index/agent-manager-hygiene-src]] |
| `src/decompose-flask-blueprint.test.js` | The file contains Node.js tests for Python Flask blueprint decomposition functions. | [[doc/index/agent-manager-hygiene-src]] |
| `src/decompose-loop-autoroute.js` | A watchdog that auto-routes stuck decompose-loop tasks to a file-decompose hub when the target is an oversized file. | [[doc/index/agent-manager-hygiene-src]] |
| `src/decompose-loop-autoroute.test.js` | The file contains JavaScript test code for a decompose-loop autoroute module. | [[doc/index/agent-manager-hygiene-src]] |
| `src/decompose-move-determinism-backfill.js` | A Node.js script that backfills a deterministicApply flag onto existing file-decompose move tasks by re-running static checks. | [[doc/index/agent-manager-hygiene-src]] |
| `src/decompose-move-determinism-backfill.test.js` | A Node.js test file verifying backfillDeterministicApply and isEligible functions with file fixtures. | [[doc/index/agent-manager-hygiene-src]] |
| `src/decompose-node-module.js` | A CommonJS module implementing deterministic extraction of self-contained top-level function declarations from source files. | [[doc/index/agent-manager-hygiene-src]] |
| `src/decompose-node-module.test.js` | The file contains JavaScript tests for a module decomposition tool, including test cases for require prelude splitting, extraction, and binding analysis. | [[doc/index/agent-manager-hygiene-src]] |
| `src/decompose-one-pass.js` | The file defines JavaScript functions for HTML file decomposition, script tag splicing, and validation checks. | [[doc/index/agent-manager-hygiene-src]] |
| `src/decompose-one-pass.test.js` | It tests buildOnePassGroupBChanges, spliceScriptTags, scriptTagFor, and planIsFullyMechanicalHtml. | [[doc/index/agent-manager-hygiene-src]] |
| `src/decompose-python-module.js` | A JavaScript file containing functions to extract Python symbols into new modules and validate the result with py_compile. | [[doc/index/agent-manager-hygiene-src]] |
| `src/decompose-python-module.test.js` | A Node.js test file verifying Python module decomposition functions with assertions on extraction, lazy imports, and block conditions. | [[doc/index/agent-manager-hygiene-src]] |
| `src/dependency-hygiene-scan.js` | A dependency hygiene scanner that detects unused, missing, and duplicate dependencies across JavaScript and Python manifests. | [[doc/index/agent-manager-hygiene-src]] |
| `src/dependency-hygiene-scan.test.js` | The file contains JavaScript test cases for a dependency hygiene scanner, including fixture helpers and assertions for unused, missing, and skipped findings. | [[doc/index/agent-manager-hygiene-src]] |
| `src/deterministic-recheck.js` | It registers observability and performance review scanner functions into a deterministic recheck registry. | [[doc/index/agent-manager-hygiene-src]] |
| `src/deterministic-recheck.test.js` | Tests for deterministic staleness recheck registry wiring and staleness-fastpath behavior. | [[doc/index/agent-manager-hygiene-src]] |
| `src/file-decompose-plan-pass.js` | It defines a JavaScript module that decomposes large source files into module plans using deterministic and model-based grouping strategies. | [[doc/index/agent-manager-hygiene-src]] |
| `src/file-decompose-plan-pass.test.js` | It is a Node.js test file importing and testing multiple functions from a module. | [[doc/index/agent-manager-hygiene-src]] |
| `src/file-decompose-to-hub.js` | A Node.js module bridging file decomposition plans to a hub, with stacked model support, preflight validation, and kill switch. | [[doc/index/agent-manager-hygiene-src]] |
| `src/file-decompose-to-hub.test.js` | The file contains Node.js tests for a file decomposition feature with environment setup and assertions. | [[doc/index/agent-manager-hygiene-src]] |
| `src/file-length-scan.js` | It is a JavaScript module that scans source files for excessive line count and writes findings to a JSON file. | [[doc/index/agent-manager-hygiene-src]] |
| `src/file-length-scan.test.js` | A Node.js test file verifying file-length-scan.js functions including countLines, findLongFiles, maxFileLines, and writeFlags. | [[doc/index/agent-manager-hygiene-src]] |
| `src/flag-inventory.js` | Exports a function that categorizes flag-based review findings into statuses like waiting, queued, blocked, done, digest, suppressed, and stale. | [[doc/index/agent-manager-hygiene-src]] |
| `src/flag-inventory.test.js` | The file contains Node.js tests for a buildFlagInventory function with assertions on counts, ordering, and edge cases. | [[doc/index/agent-manager-hygiene-src]] |
| `src/flag-store.js` | Exports a reconcileFlags function that reconciles flag arrays with fresh findings, preserving original objects and handling suppressed findings. | [[doc/index/agent-manager-hygiene-src]] |
| `src/flag-store.test.js` | A Node.js test file defining unit tests for a flag reconciliation function with various scenarios. | [[doc/index/agent-manager-hygiene-src]] |
| `src/function-length-grounding-check.js` | The file defines a function length grounding check with deterministic and semantic verification. | [[doc/index/agent-manager-hygiene-src]] |
| `src/function-length-grounding-check.test.js` | A Node.js test file verifying a grounding check module's deterministic and model-assisted verdict parsing. | [[doc/index/agent-manager-hygiene-src]] |
| `src/function-length-review.js` | A JavaScript module implementing a two-stage function-length review pipeline with snippet extraction and prompt assembly. | [[doc/index/agent-manager-hygiene-src]] |
| `src/function-length-review.test.js` | The file contains JavaScript tests for a function length review plugin, including helper functions and test cases for task generation and snippet handling. | [[doc/index/agent-manager-hygiene-src]] |
| `src/function-length-scan.js` | A JavaScript module that scans source files for functions exceeding a configurable line length threshold. | [[doc/index/agent-manager-hygiene-src]] |
| `src/function-length-scan.test.js` | Tests for function length scanning utilities including JS and Python function detection and project scanning. | [[doc/index/agent-manager-hygiene-src]] |
| `src/hot-file-guard.js` | It exports a function checking git log for recent commits and a configurable hot file days constant. | [[doc/index/agent-manager-hygiene-src]] |
| `src/hot-file-guard.test.js` | It tests fileHasRecentCommits behavior and HOT_FILE_DAYS configuration in hot-file-guard.js. | [[doc/index/agent-manager-hygiene-src]] |
| `src/hygiene-family.js` | It defines hygiene family configurations and a function to create family objects with optional candidate document support. | [[doc/index/agent-manager-hygiene-src]] |
| `src/hygiene-family.test.js` | It tests hygiene family registration, inventory collection, and core-driven registration flags. | [[doc/index/agent-manager-hygiene-src]] |
| `src/low-confidence-digest.js` | It exports constants and functions for selecting low-confidence findings and parsing digest verdicts. | [[doc/index/agent-manager-hygiene-src]] |
| `src/low-confidence-digest.test.js` | It tests selectLowConfidenceBatch ordering and parseDigestVerdicts parsing, range filtering, and missing block handling. | [[doc/index/agent-manager-hygiene-src]] |
| `src/observability-review.js` | It contains JavaScript code for an observability review plugin with configuration constants, file caching, and code window functions. | [[doc/index/agent-manager-hygiene-src]] |
| `src/observability-review.test.js` | It contains unit tests for nextObservabilityReviewTask with setup helpers and four test cases. | [[doc/index/agent-manager-hygiene-src]] |
| `src/observability-scan.js` | A JavaScript script detecting silent catch blocks and observability hygiene issues using regex heuristics. | [[doc/index/agent-manager-hygiene-src]] |
| `src/observability-scan.test.js` | It contains JavaScript unit tests for an observability scan module. | [[doc/index/agent-manager-hygiene-src]] |
| `src/performance-review.js` | A JavaScript module implementing a performance review pipeline with prompts, suppression checks, and configuration constants. | [[doc/index/agent-manager-hygiene-src]] |
| `src/performance-review.test.js` | It contains unit tests for nextPerformanceReviewTask covering null returns, triage tasks, duplicate prevention, and rescan intervals. | [[doc/index/agent-manager-hygiene-src]] |
| `src/performance-scan.js` | A JavaScript file containing a performance-hygiene scanner that detects synchronous I/O and sequential awaits in loops for both JS and Python code. | [[doc/index/agent-manager-hygiene-src]] |
| `src/performance-scan.test.js` | It contains unit tests for a performance scanner that checks JavaScript and Python code for anti-patterns. | [[doc/index/agent-manager-hygiene-src]] |
| `src/proactive-file-decompose-sweep.js` | It defines a proactive file decomposition sweep with throttle caps, hot-file handling, and a kill switch. | [[doc/index/agent-manager-hygiene-src]] |
| `src/proactive-file-decompose-sweep.test.js` | The file contains JavaScript test cases for a proactive file decomposition sweep module. | [[doc/index/agent-manager-hygiene-src]] |
| `src/project-capabilities.js` | It exports a function that detects available metrics and logging libraries from dependency manifests and returns a capability profile. | [[doc/index/agent-manager-hygiene-src]] |
| `src/project-capabilities.test.js` | It contains unit tests for a function that detects project metrics and logging dependencies. | [[doc/index/agent-manager-hygiene-src]] |
| `src/scan-utils.js` | It defines shared scanner utilities including source file listing, minification detection, line indexing, and brace body extraction. | [[doc/index/agent-manager-hygiene-src]] |
| `src/scan-utils.test.js` | It contains Node.js unit tests for functions including extractBraceBody, extractIndentedBlock, leadingWhitespace, listSourceFiles, isLikelyMinified, lineOfIndex, stripNonCode, isTestFile, and windowFromContent. | [[doc/index/agent-manager-hygiene-src]] |
| `src/silent-catch-rules.js` | It defines rules to classify silent catch blocks as keep, low, or dismiss based on try calls and catch body content. | [[doc/index/agent-manager-hygiene-src]] |
| `src/silent-catch-rules.test.js` | The file defines Node.js tests for classifySilentCatch and siteKey functions with assertions on tier values. | [[doc/index/agent-manager-hygiene-src]] |
| `src/suppression-store.js` | A persistent false-positive suppression ledger for deterministic maintenance review sources. | [[doc/index/agent-manager-hygiene-src]] |
| `src/suppression-store.test.js` | The file contains Node.js tests for a suppression store module, covering recording, querying, and false positive handling. | [[doc/index/agent-manager-hygiene-src]] |
| `src/test-health-review.js` | It exports a review function that processes test-health flags to create tasks or dismiss them based on suppression status. | [[doc/index/agent-manager-hygiene-src]] |
| `src/test-health-scan.js` | A JavaScript test-health scanner detecting skipped tests, assertion-free bodies, and unsandboxed resource references. | [[doc/index/agent-manager-hygiene-src]] |
| `src/todo-aging-fix.js` | It defines a fix function that deletes stale TODO comment lines from source files based on resolved findings. | [[doc/index/agent-manager-hygiene-src]] |
| `src/todo-aging-review.js` | A JavaScript module implementing fuzzy matching and entity extraction logic for reviewing stale TODO comments. | [[doc/index/agent-manager-hygiene-src]] |
| `src/todo-aging-review.test.js` | The file contains JavaScript test cases for functions that extract entities from TODO comments and check their existence in a codebase. | [[doc/index/agent-manager-hygiene-src]] |
| `src/todo-aging-scan.js` | A Node.js script scanning source files for stale TODO/FIXME/HACK/XXX comments using git blame date comparison. | [[doc/index/agent-manager-hygiene-src]] |
| `src/todo-aging-scan.test.js` | Unit tests for todo-aging-scan.js covering comment detection, git-blame aging, vendor skipping, and env override. | [[doc/index/agent-manager-hygiene-src]] |
| `src/triage-gate.js` | The file defines a triage gate that classifies findings as real, false positive, or uncertain using strict JSON responses. | [[doc/index/agent-manager-hygiene-src]] |
| `src/triage-gate.test.js` | It contains Node.js tests for triage-gate variants, including registration, parsing, prompt building, and queue behavior. | [[doc/index/agent-manager-hygiene-src]] |
| `src/triage-sources.js` | It registers performance_triage and observability_triage sources with their respective parent tasks and hygiene families. | [[doc/index/agent-manager-hygiene-src]] |
| `src/unused-export-scan.js` | A CommonJS/ES module unused-export scanner that collects real call sites for downstream triage. | [[doc/index/agent-manager-hygiene-src]] |
| `src/unused-export-scan.test.js` | A Node.js test file verifying ES/TS export extraction, CommonJS handling, and unused export detection logic. | [[doc/index/agent-manager-hygiene-src]] |
| `src/unused-export.js` | The file contains JavaScript code for dead code triage, including path resolution, symbol extraction, review guidance, and utility functions. | [[doc/index/agent-manager-hygiene-src]] |
| `src/unused-export.test.js` | The file contains Node.js tests for an unused export detection plugin, including setup helpers and assertions for task generation and apply behavior. | [[doc/index/agent-manager-hygiene-src]] |
| `src/cyclomatic-complexity-review.js` | A Node.js module exporting a function that returns true if any path segment is exactly 'vendor'. | [[doc/index/agent-manager-hygiene-src]] |
| `src/dedupe-call-sites.test.js` | It tests that every call to applyArchDiscoveryCandidates in specified files passes dedupe: true. | [[doc/index/agent-manager-hygiene-src]] |
| `src/env-scan.js` | It is a Node.js script that scans source files for environment variable reads and compares them against .env.example and README documentation. | [[doc/index/agent-manager-hygiene-src]] |
| `src/magic-literal-scan.js` | A JavaScript module that scans files for overused numeric and string literals, excluding common values and specific patterns. | [[doc/index/agent-manager-hygiene-src]] |
| `src/plugins-scan.js` | It scans plugins.json for dead entries by checking if register paths exist on disk and if register files contain registerTaskSource calls. | [[doc/index/agent-manager-hygiene-src]] |
| `src/python-stdlib-names.js` | It exports a frozen array of Python standard library module names. | [[doc/index/agent-manager-hygiene-src]] |
| `src/register.test.js` | The file contains Node.js tests verifying register.js registration behavior, symlink checks, and source configuration assertions. | [[doc/index/agent-manager-hygiene-src]] |
| `src/vendor-exclusion.js` | Exports a function that checks if a path contains vendor, node_modules, .venv, or third_party segments. | [[doc/index/agent-manager-hygiene-src]] |

## Section 17 — `test-health-temp/`

| File | What it is for | Context |
|---|---|---|
| `test-health-temp/test_example.js` | It defines two tests and requires an unsandboxed gpuLease module. | [[doc/index/agent-manager-hygiene-test-health-temp]] |

## Section 18 — `tests/`

| File | What it is for | Context |
|---|---|---|
| `tests/magic-literal-scan.test.js` | A Node.js test file verifying magic literal detection, exclusion rules, and threshold enforcement across JavaScript and Python files. | [[doc/index/agent-manager-hygiene-tests]] |
