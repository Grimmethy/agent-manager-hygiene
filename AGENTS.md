# Agent instructions
This repository (agent-manager-hygiene) holds programming-hygiene task sources for the agent-manager pipeline. They are loaded out-of-tree via AGENT_MANAGER_REGISTER_PATH.

- Language: JavaScript. Requires Node.js >=22.5.0.
- Tests use node:test. Run one test file at a time, for example `node --test src/<name>.test.js`. Never run the whole suite.
- Keep changes scoped to the files the task names. Do not commit, push, or open pull requests from an agent session; the pipeline handles landing.
- Do not put personal data or credentials in any committed file.
