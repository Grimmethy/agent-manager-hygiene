# agent-manager-hygiene: root folder

<!-- wiki-index:start -->
Back to the [[doc/index/agent-manager-hygiene|repo map]].

## files

- `.gitignore` -- Excludes node_modules, package-lock.json, and all log files from version control.
- `AGENTS.md` -- It describes agent instructions for a JavaScript repository using node:test with scoped changes and no commits.
- `CLAUDE.md` -- a note that only says "@AGENTS.md"
- `LICENSE` -- MIT license granting permission to use, copy, modify, merge, publish, distribute, sublicense, and sell the Software.
- `README.md` -- A README documenting a hygiene plugin that reviews code quality for an agent-manager pipeline.
- `package.json` -- A package.json defining a private MIT-licensed Node project with agent-manager dependency, test script, and Node 22.5.0 engine requirement.
- `plugins.json` -- A JSON array of six plugin objects, each with a name and registerPath property.
- `register.js` -- It registers hygiene task sources with a shared registry and requires decompose modules as side effects.
<!-- wiki-index:end -->
