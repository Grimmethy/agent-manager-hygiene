# agent-manager-hygiene: scripts/

<!-- wiki-index:start -->
Back to the [[doc/index/agent-manager-hygiene|repo map]].

## decompose

- `scripts/decompose-blueprint-extract.py` -- A Python script that extracts Flask view functions into a new blueprint module and outputs JSON.
- `scripts/decompose-plan-check.py` -- A Python script that statically analyzes a source file to check symbol definitions, external references, and cross-module dependencies.
- `scripts/decompose-python-module-extract.py` -- A Python script that extracts module-level functions from a source file and outputs JSON with the new file content and reduced source.

## other

- `scripts/backfill-inconclusive-suppressions.js` -- A Node script that replays completed review tasks to backfill suppression attempt counts and promote suppressed items.
- `scripts/check-python-undefined-names.py` -- A Python script that uses AST to find undefined names in Python files.
- `scripts/replay-deadcode-prefilter.js` -- Replays a dead-code prefilter against historical triage outcomes to count wrongly dismissed dead symbols.
- `scripts/report-deadcode-prefilter.js` -- A Node.js script that compares dead-code pre-filter predictions against triage outcomes and reports readiness to enable the feature.
- `scripts/triage-replay.js` -- A Node script that replays recorded tasks through a triage gate using Ollama and writes a JSON report.
<!-- wiki-index:end -->
