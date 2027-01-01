'use strict';

// Architecture task sources -- arch_discovery, arch_review, arch_import, arch_import_review.
// Extracted from agent-manager's src/task-sources.js + src/apply-group-a.js (2026-08-27,
// Phase 2 of the hygiene-plugin split). Wired via register(deps) from ../register.js with
// the injected-deps bag; imports only already-public agent-manager extension points.
//
// arch_review / arch_import_review are consumers of agent-manager's own
// nextCandidateFulfillmentTask (which stays in core -- backlog_fulfillment uses it too),
// pointed at the arch / arch-import candidate docs. arch_discovery / arch_import are the
// generators, each with a deterministic no-LLM apply that appends to the candidate doc
// (via candidate-docs.js's applyArchDiscoveryCandidates, shared with core).
//
// arch-discovery-structcheck.js and arch-import-fetch.js stay in agent-manager core:
// the structcheck is invoked by the worker as a subprocess by hardcoded path, and
// arch-import-fetch is a repo-search harness shared with non-hygiene self-audit sources.

const { hygieneFamily } = require('./hygiene-family.js');
const { logSwallowed } = require('./log-swallowed.js');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { registerTaskSource, updateTaskSource } = require('agent-manager/src/task-source-registry.js');
const { applyArchDiscoveryCandidates } = require('agent-manager/src/candidate-docs.js');
const { writeJsonAtomicSync } = require('agent-manager/src/atomic-write.js');
const {
  archReviewPlanPrompt, archReviewImplementPrompt,
  archDiscoveryPlanPrompt, archDiscoveryImplementPrompt,
  archImportPlanPrompt, archImportImplementPrompt,
} = require('agent-manager/src/prompts.js');
const { computePremiseEvidence, runPremiseCheck } = require('./arch-import-premise-check.js');
const { runGroundingCheck: runArchImportGroundingCheck } = require('./arch-import-grounding-check.js');
const { runGroundingCheck: runArchDiscoveryGroundingCheck } = require('./arch-discovery-grounding-check.js');

// Review-gate guidance for the two arch generators, read by agent-manager's review-task.js
// buildVerdictPrompt off source.reviewGuidance (ADR-0022 Stage A2: the plugin that defines
// the work defines how its draft is judged). Core keeps a byte-identical FALLBACK_REVIEW_GUIDANCE
// for these two names so its gate stays correct when this plugin isn't loaded; that fallback
// goes away in Stage G once this field is the only source.
const ARCH_DISCOVERY_REVIEW_GUIDANCE = 'This is an architecture-discovery task: finding ZERO real issues in the given files is a valid, EXPECTED, and often correct outcome -- do not reject a draft merely for concluding there is nothing worth flagging. Only reject an empty result if the draft itself looks like it never actually engaged with the given file content (e.g. generic boilerplate with no reference to anything specific in the files).';
const ARCH_IMPORT_REVIEW_GUIDANCE = "This is an architecture-import task (an idea from an external project, being checked against agent-manager's own code): the drafter was told to output nothing if the harness search found no real agent-manager files this idea concretely applies to -- do not reject an empty result on that basis alone. Reject only if the draft names a file the harness search results do NOT show, or proposes something contradicted by the real file content given.";

// arch_import_review's own guidance (2026-09-04, AC-8 incident): a candidate imported from
// an external project can make a claim about agent-manager's CURRENT code that is simply
// false (AC-8 claimed review-task.js uses different verdict field names per domain -- it
// doesn't, all its returns share the same small vocabulary). `premiseEvidence` in the
// grounding is a deterministic check of that claim against the real fetched content --
// see arch-import-premise-check.js. This is the review-time backstop for a non-split diff
// that still reaches review; the split path itself is gated earlier, in
// finalizeCandidateFulfillment (agent-manager core), before this review ever runs.
const ARCH_IMPORT_REVIEW_PREMISE_GUIDANCE = 'The candidate\'s Problem statement makes a claim about agent-manager\'s CURRENT code. `premiseEvidence` in the grounding above is a deterministic check of that claim against the real fetched file content. If it lists a contradiction (a cited symbol that is not where the candidate says it is, or a claimed inconsistency the fetched code does not actually show), REJECT regardless of how well-formed the diff or split looks -- a correct fix for a false premise is still wrong. An empty premiseEvidence means nothing checkable was found there; judge normally.';

// Tiny helpers duplicated from task-sources.js (which keeps them unexported) rather than
// reached across a module boundary -- same convention the maintenance modules follow.
function slugifyForId(str) {
  return str.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '').replace(/[^a-z0-9]+/g, '-');
}
function readIfExists(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

// --- Source: arch_discovery -- generates new candidates for one graphify community at a
// time (priority 80). Deliberately picked AFTER arch_review (the consumer): new candidates
// are only generated once there's nothing left to consume. The model has no filesystem
// access, so every real file this needs is read here and embedded verbatim into
// promptContext. Budget was 60000, cut to ~2x local-client.js's num_ctx=8192 default which
// arch_discovery's plan call never overrides.
const ARCH_DISCOVERY_CONTEXT_BUDGET_CHARS = 24000;

function loadGraph(graphPath) {
  const graphText = readIfExists(graphPath);
  if (!graphText) return null;

  let graph;
  try {
    graph = JSON.parse(graphText);
  } catch (error) {
    logSwallowed('arch loadGraph', graphPath, error);
    return null;
  }
  if (!graph || !Array.isArray(graph.nodes) || !Array.isArray(graph.links)) return null;
  return graph;
}

// Ranks a community's member files by degree and applies the context budget -- the exact
// file set arch_discovery actually shows the model. Extracted (2026-09-24, community-2
// duplicate incident) so communityContentHash and buildArchDiscoveryTaskForCommunity
// share ONE definition of "this community's reviewed content" instead of two: the hash
// used to be computed over the community's FULL raw graph membership while the model saw
// only the ranked/budgeted subset, so a real commit touching some peripheral, never-shown,
// low-degree member file (a routine occurrence on a self-hosting pipeline that is
// continuously applying its own triage-batch commits to master) changed the hash even
// though the reviewed content was byte-identical -- confirmed live: two arch_discovery
// runs of the same "scripts" community, 9 minutes apart, produced different hashes and
// therefore two near-duplicate candidate write-ups for the same 4 files, despite no
// change to any of those 4 files themselves. Returns { files } -- files is [] when the
// community has no readable member.
//
// Degree = how many times a node's id appears as EITHER end of ANY link in the whole
// graph, not just links within this community -- a file's real architectural weight
// includes its cross-community connections.
function selectBudgetedCommunityFiles(chosen, graph, repoRoot) {
  const memberNodes = graph.nodes.filter((n) => n.community === chosen.id);
  if (memberNodes.length === 0) return { files: [] };

  const degreeByNodeId = {};
  for (const link of graph.links) {
    degreeByNodeId[link.source] = (degreeByNodeId[link.source] || 0) + 1;
    degreeByNodeId[link.target] = (degreeByNodeId[link.target] || 0) + 1;
  }

  const degreeByFile = {};
  for (const node of memberNodes) {
    if (!node.source_file) continue;
    degreeByFile[node.source_file] = (degreeByFile[node.source_file] || 0) + (degreeByNodeId[node.id] || 0);
  }
  const rankedFiles = Object.entries(degreeByFile).sort((a, b) => b[1] - a[1]);

  // A file that does not fit is SKIPPED, not a stop signal: the loop used to `break`, so a
  // community whose top-ranked file alone exceeded the budget was handed zero files and the
  // model correctly reported "nothing to review" (confirmed live 2026-09-19, PropertyForager
  // community 2: PropertyDetailPanel.tsx, 24379 chars vs the 24000 budget). If NOTHING fits,
  // fall back to the top-ranked readable file truncated to the budget rather than sending an
  // empty list.
  const files = [];
  let budgetUsed = 0;
  let topReadable = null;
  for (const [sourceFile, degree] of rankedFiles) {
    const content = readIfExists(path.join(repoRoot, sourceFile));
    if (content == null) continue; // skip unreadable/missing files, never throw
    if (!topReadable) topReadable = { path: sourceFile, degree, content };
    if (budgetUsed + content.length > ARCH_DISCOVERY_CONTEXT_BUDGET_CHARS) continue;
    files.push({ path: sourceFile, degree, content });
    budgetUsed += content.length;
  }
  if (files.length === 0 && topReadable) {
    files.push({
      ...topReadable,
      content: topReadable.content.slice(0, ARCH_DISCOVERY_CONTEXT_BUDGET_CHARS) + '\n/* ...truncated to fit the context budget... */\n',
    });
  }
  return { files };
}

// Content hash of a community's REVIEWED content (2026-09-24, staleness fix -- see the
// long comment on isCommunityCovered() below for the incident this traces back to, and
// selectBudgetedCommunityFiles's own header for why this hashes the budgeted `files` list
// rather than the community's full raw graph membership): each shown file's path +
// current content, hashed together. Two reads of the same budgeted file set with
// byte-identical content always produce the same hash regardless of the community's `id`
// (an unstable enumerate() position that can shift across graph rebuilds), and regardless
// of unrelated churn in member files the model never actually sees. Sorted by path (not
// degree) so a genuine near-tie in degree ranking can't flip hash order without changing
// content.
function communityContentHash(files) {
  const hash = crypto.createHash('sha256');
  for (const { path: file, content } of [...files].sort((a, b) => a.path.localeCompare(b.path))) {
    hash.update(file);
    hash.update('\0');
    hash.update(content || '');
    hash.update('\0');
  }
  return hash.digest('hex').slice(0, 12);
}

// Builds the actual arch_discovery task for one already-chosen community (candidates-doc
// tail, id/title/promptContext shape), given its current content hash and its already-
// selected budgeted file list (selectBudgetedCommunityFiles). Extracted from
// nextArchDiscoveryTask() (2026-09-24) so a forced full-coverage sweep
// (force-arch-discovery-sweep.js) can build a task per community without duplicating this
// logic -- the one-at-a-time picker below is now just this helper plus selection.
function buildArchDiscoveryTaskForCommunity(chosen, contentHash, files, { repoRoot, archReviewCandidatesPath, defaultDomain }) {
  if (files.length === 0) return null;

  const candidatesTail = readIfExists(archReviewCandidatesPath);
  const existingCandidatesTail = candidatesTail ? candidatesTail.slice(-4000) : '';

  return {
    // Content-hash suffix (2026-09-24, see isCommunityCovered() below): a content change
    // produces a different hash -> a different, never-before-seen id -> eligible for
    // re-review. Unchanged content always reproduces the exact same id -> still correctly
    // deduped as already covered by taskIdExistsInQueue's normal permanent-by-id memory.
    id: 'arch-discovery-community-' + chosen.id + '-' + contentHash,
    domain: defaultDomain,
    source: 'arch_discovery',
    title: 'Architecture discovery: ' + chosen.name,
    promptContext: {
      communityId: chosen.id,
      communityName: chosen.name,
      contentHash,
      files,
      existingCandidatesTail,
    },
  };
}

function sortedCommunitiesByCoverage(communityCoveragePath) {
  const coverageText = readIfExists(communityCoveragePath);
  if (!coverageText) return null;

  let coverage;
  try {
    coverage = JSON.parse(coverageText);
  } catch {
    return null;
  }
  if (!coverage || !Array.isArray(coverage.communities) || coverage.communities.length === 0) return null;

  // Oldest lastReviewedAt first; null (never reviewed) sorts before any real timestamp.
  return [...coverage.communities].sort((a, b) => {
    const at = a.lastReviewedAt ? Date.parse(a.lastReviewedAt) : -Infinity;
    const bt = b.lastReviewedAt ? Date.parse(b.lastReviewedAt) : -Infinity;
    return at - bt;
  });
}

// Pre-hash legacy id (every community reviewed before 2026-09-24): plain
// 'arch-discovery-community-<id>', no content hash. taskIdExistsInQueue's dedup is
// permanent-by-id with no timestamp/content comparison at all, so before this fix a
// community whose id and file-membership stayed the same but whose CONTENT changed looked
// "already done" forever -- confirmed live: 0 of 16 communities had ever had
// lastReviewedAt stamped by a real review, so re-review had no signal to key off at all.
// See SecondBrain/Research/architecture-review.md's staleness section.
function legacyTaskId(communityId) {
  return 'arch-discovery-community-' + communityId;
}

// --- Dirty signals from change_review (2026-09-24) ----------------------------------
// A second, structurally independent staleness detector, alongside the content-hash
// check above: change_review, as it walks every commit landing on the default branch for
// its own correctness pass, ALSO flags any community whose files that commit touched
// (change-review.js's flagDirtyCommunities()) into communityDirtySignalsPath.
//
// Dual-writer: arch.js also writes this file via clearDirtySignal() (subtractive --
// removes a flag after a task is handed out), while change_review writes additively
// (adds flags as commits land). Both perform read-modify-write on the same JSON file.
//
// Race window: if clearDirtySignal and change_review interleave within a tick, the
// subtractive write can clear a flag just set by the additive writer, leaving a stale
// flag state. This is acceptable because: (a) both operations are idempotent (clearing
// a non-existent flag is a no-op; adding an already-present flag is a no-op), and
// (b) the worst case is a community staying flagged dirty one tick longer than necessary
// before change_review's next pass re-flags it -- no data loss, no incorrect behavior.
//
// This exists as deliberate redundancy: the hash check already recomputes content fresh
// on every call, but that's a SINGLE code path -- a bug in it (or in graph.json itself)
// would silently blind the whole staleness mechanism with nothing to catch it. This
// gives a second, unrelated path (git-diff-driven, not content-hash-driven) to the same
// "this community changed" conclusion.
function readDirtySignals(communityDirtySignalsPath) {
  const text = readIfExists(communityDirtySignalsPath);
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

// Consumed the moment a fresh task is handed back for that community (same "task exists
// = handled" semantics as the rest of this file) -- not at apply/completion time, so a
// community doesn't stay flagged dirty for its whole review cycle once already picked up.
//
// WRITE SEMANTICS: subtractive -- removes a flag from communityDirtySignalsPath.
// Performs read-modify-write on the same file as change_review's additive writer.
// See readDirtySignals()'s comment for the race window and why it's acceptable.
function clearDirtySignal(communityDirtySignalsPath, communityId) {
  const signals = readDirtySignals(communityDirtySignalsPath);
  const key = String(communityId);
  if (!(key in signals)) return;
  delete signals[key];
  writeJsonAtomicSync(communityDirtySignalsPath, signals);
}

// A community counts as covered at its CURRENT content if ALL of:
//  (a) change_review hasn't flagged it dirty since it was last reviewed (dirty signals
//      above always win -- a dirty flag means "not covered", full stop, regardless of
//      what the hash check below says); AND either
//  (b) the hash-suffixed id for that exact content already has a task (new-style, added
//      2026-09-24) -- this exact code was already reviewed, verbatim; or
//  (c) it has a legacy (pre-hash) terminal task AND its recorded lastReviewedContentHash
//      (backfilled once by scripts/backfill-arch-discovery-content-hashes.js at rollout)
//      still matches the current hash -- i.e. nothing has changed since the backfill
//      grandfathered it in as "reviewed as of right now". Without this grandfather clause,
//      shipping the hash suffix would make every one of the 16 already-reviewed
//      communities look stale simultaneously and re-queue itself the moment this landed,
//      even though nothing had actually changed.
// Otherwise (dirty-flagged, or a legacy task exists but the hash moved past its
// backfilled value, or nothing has ever been queued for this community at all) it is NOT
// covered -- eligible again.
function isCommunityCovered(community, contentHash, taskIdExistsInQueue, dirtySignals) {
  if (dirtySignals && String(community.id) in dirtySignals) return false;
  if (taskIdExistsInQueue('arch-discovery-community-' + community.id + '-' + contentHash)) return true;
  if (community.lastReviewedContentHash === contentHash && taskIdExistsInQueue(legacyTaskId(community.id))) return true;
  return false;
}

function nextArchDiscoveryTask({ getConfig, taskIdExistsInQueue }) {
  const { repoRoot, communityCoveragePath, graphPath, archReviewCandidatesPath, communityDirtySignalsPath, defaultDomain } = getConfig();
  const sorted = sortedCommunitiesByCoverage(communityCoveragePath);
  if (!sorted) return null;
  const graph = loadGraph(graphPath);
  if (!graph) return null;
  const dirtySignals = readDirtySignals(communityDirtySignalsPath);

  for (const community of sorted) {
    const { files } = selectBudgetedCommunityFiles(community, graph, repoRoot);
    if (files.length === 0) continue; // no readable member files -- try the next one instead
    const contentHash = communityContentHash(files);
    if (isCommunityCovered(community, contentHash, taskIdExistsInQueue, dirtySignals)) continue;
    const task = buildArchDiscoveryTaskForCommunity(community, contentHash, files, { repoRoot, archReviewCandidatesPath, defaultDomain });
    if (task) {
      clearDirtySignal(communityDirtySignalsPath, community.id);
      return task;
    }
  }
  return null; // every community already covered at its current content
}

// Forced full-coverage sweep (2026-09-24, user request to get back to a solid base level
// after a large volume of unreviewed changes): the normal next() above hands back ONE
// community per call, gated behind the generation-throttle's one-pending-task-at-a-time
// default -- getting through every stale/uncovered community this way can take many
// worker ticks. This returns a task for EVERY community not covered at its current
// content (per isCommunityCovered above) all at once, so force-arch-discovery-sweep.js
// (agent-manager scripts/) can queue the whole backlog directly into pending/ in one shot
// and let the already-running workers (arch_discovery is priority 3, near the top of the
// ladder -- see agent-manager.env's AGENT_MANAGER_TASK_PRIORITIES) drain it on their
// normal cadence.
function allPendingArchDiscoveryTasks({ getConfig, taskIdExistsInQueue }) {
  const { repoRoot, communityCoveragePath, graphPath, archReviewCandidatesPath, communityDirtySignalsPath, defaultDomain } = getConfig();
  const sorted = sortedCommunitiesByCoverage(communityCoveragePath);
  if (!sorted) return [];
  const graph = loadGraph(graphPath);
  if (!graph) return [];
  const dirtySignals = readDirtySignals(communityDirtySignalsPath);

  const tasks = [];
  for (const community of sorted) {
    const { files } = selectBudgetedCommunityFiles(community, graph, repoRoot);
    if (files.length === 0) continue;
    const contentHash = communityContentHash(files);
    if (isCommunityCovered(community, contentHash, taskIdExistsInQueue, dirtySignals)) continue;
    const task = buildArchDiscoveryTaskForCommunity(community, contentHash, files, { repoRoot, archReviewCandidatesPath, defaultDomain });
    if (task) {
      clearDirtySignal(communityDirtySignalsPath, community.id);
      tasks.push(task);
    }
  }
  return tasks;
}

// --- Source: arch_import -- promotes a deep_dive Use/Adapt finding into a real,
// agent-manager-grounded architecture candidate (priority 81, ADR-0020,
// docs/arch-import-pipeline.md). Scans every UsefulProjectIndex/analysis/<project>.md for
// **ID:**-tagged items not yet a key in import-coverage.json, adds them with
// promotedAt: null, then picks the oldest not-yet-promoted Use/Adapt item not already
// in-flight. ARCH_IMPORT_RETRY_COOLDOWN_MS stops the same just-attempted item being
// re-picked every tick while nothing about the codebase has changed.
const ARCH_IMPORT_RETRY_COOLDOWN_MS = 24 * 60 * 60 * 1000;

function nextArchImportTask({ getConfig, taskIdExistsInQueue }) {
  const { repoRoot, deepDiveAnalysisDir, deepDiveCoveragePath, importCoveragePath, defaultDomain } = getConfig();
  // Same convention nextDeepDiveTask()/nextProjectSearchTask() already use.
  const projectTag = path.basename(repoRoot);

  let entries;
  try {
    entries = fs.readdirSync(deepDiveAnalysisDir, { withFileTypes: true });
  } catch {
    return null; // no analysis dir yet -- nothing to promote
  }

  // Scoping fix (2026-07-27): an analysis doc only contributes candidates when
  // deep-dive-coverage.json says that external project was onboarded FOR this consumer
  // project. A doc with no recorded relevantToProject predates this fix and is excluded.
  let deepDiveCoverage;
  try {
    deepDiveCoverage = JSON.parse(readIfExists(deepDiveCoveragePath) || '{"projects":{}}');
  } catch (err) {
    console.error('nextArchImportTask: failed to parse deep-dive coverage file at', deepDiveCoveragePath, '--', err && err.message ? err.message : err, '; falling back to empty coverage');
    deepDiveCoverage = { projects: {} };
  }
  const relevantSlugs = new Set(
    Object.entries(deepDiveCoverage.projects || {})
      .filter(([, proj]) => proj.relevantToProject === projectTag)
      .map(([slug]) => slug),
  );

  let coverage;
  try {
    coverage = JSON.parse(readIfExists(importCoveragePath) || '{"items":{}}');
  } catch (err) {
    console.error('nextArchImportTask: failed to parse import coverage file at', importCoveragePath, '--', err && err.message ? err.message : err, '; falling back to empty coverage');
    coverage = { items: {} };
  }
  if (!coverage.items) coverage.items = {};

  let coverageChanged = false;
  const candidates = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    const projectSlug = entry.name.replace(/\.md$/, '');
    if (!relevantSlugs.has(projectSlug)) continue;
    const text = readIfExists(path.join(deepDiveAnalysisDir, entry.name));
    if (!text) continue;

    // Split on H2 ("## ") item headings -- drop index 0, the "# <project> -- Deep Dive" H1.
    const blocks = text.split(/(?=^## )/m).slice(1);
    for (const block of blocks) {
      const idMatch = block.match(/^\*\*ID:\*\*\s*(\S+)/m);
      if (!idMatch) continue;
      const itemId = idMatch[1];

      if (!(itemId in coverage.items)) {
        coverage.items[itemId] = { promotedAt: null, candidateId: null, projectSlug };
        coverageChanged = true;
      }
      const itemCoverage = coverage.items[itemId];
      if (itemCoverage.promotedAt) continue; // a REAL candidate was produced -- genuinely done
      if (itemCoverage.lastAttemptedAt && Date.now() - Date.parse(itemCoverage.lastAttemptedAt) < ARCH_IMPORT_RETRY_COOLDOWN_MS) continue;

      const ratingMatch = block.match(/^\*\*Rating:\*\*\s*(\S+)/m);
      const rating = ratingMatch ? ratingMatch[1] : '';
      if (rating !== 'Use' && rating !== 'Adapt') continue;

      const titleMatch = block.match(/^##\s*(.+)$/m);
      const filesMatch = block.match(/^\*\*Files:\*\*\s*(.+)$/m);
      const rationaleAnchor = filesMatch ? filesMatch[0] : idMatch[0];
      const rationale = block.slice(block.indexOf(rationaleAnchor) + rationaleAnchor.length).trim();

      candidates.push({
        itemId,
        projectSlug,
        title: titleMatch ? titleMatch[1].trim() : itemId,
        rating,
        files: filesMatch ? filesMatch[1].trim() : '',
        rationale,
      });
    }
  }

  if (coverageChanged) {
    fs.mkdirSync(path.dirname(importCoveragePath), { recursive: true });
    fs.writeFileSync(importCoveragePath, JSON.stringify(coverage, null, 2));
  }

  // Sort by itemId string only for a stable, reproducible pick across repeated calls, not
  // a claim of real chronological ordering across projects.
  candidates.sort((a, b) => a.itemId.localeCompare(b.itemId));

  for (const c of candidates) {
    const taskId = 'arch-import-' + c.itemId;
    if (taskIdExistsInQueue(taskId)) continue;

    return {
      id: taskId,
      domain: defaultDomain,
      source: 'arch_import',
      title: `Arch import: ${c.title} (from ${c.projectSlug})`,
      promptContext: {
        itemId: c.itemId,
        sourceProject: c.projectSlug,
        itemTitle: c.title,
        rating: c.rating,
        itemFiles: c.files,
        itemRationale: c.rationale,
      },
    };
  }

  return null;
}

// arch_import's apply step (ADR-0020): wraps applyArchDiscoveryCandidates (same
// markdown-candidate append, since the format is byte-compatible modulo the Source: line)
// plus stamping import-coverage.json's item entry. Only a REAL candidate (result.skipped
// === false) is terminal; a skip just records lastAttemptedAt so nextArchImportTask can
// retry it later. Moved here from agent-manager's apply-group-a.js (2026-08-27) -- only
// arch_import ever used it.
function applyArchImportCandidate({ implementResponse, candidatesPath, importCoveragePath, task }) {
  const { itemId, sourceProject } = task.promptContext;

  const result = applyArchDiscoveryCandidates({ implementResponse, candidatesPath, docTitle: '# Architecture Import Candidates' });

  let coverage;
  try {
    coverage = JSON.parse(fs.existsSync(importCoveragePath) ? fs.readFileSync(importCoveragePath, 'utf8') : '{"items":{}}');
  } catch (err) {
    console.error('applyArchImportCandidate: failed to parse import coverage file at', importCoveragePath, 'for item', itemId, 'from', sourceProject, '--', err && err.message ? err.message : err, '; falling back to empty coverage');
    coverage = { items: {} };
  }
  if (!coverage.items) coverage.items = {};
  const nowIso = new Date().toISOString();
  coverage.items[itemId] = {
    promotedAt: result.skipped ? (coverage.items[itemId]?.promotedAt ?? null) : nowIso,
    candidateId: result.skipped ? (coverage.items[itemId]?.candidateId ?? null) : result.candidateIds[0],
    lastAttemptedAt: nowIso,
    projectSlug: sourceProject,
  };
  fs.mkdirSync(path.dirname(importCoveragePath), { recursive: true });
  writeJsonAtomicSync(importCoveragePath, coverage);

  return result;
}

function register({ getConfig, nextCandidateFulfillmentTask, taskIdExistsInQueue, taskPriority }) {
  // arch_review -- consumer of nextCandidateFulfillmentTask against arch_discovery's doc.
  // reasoningTier 'high': arch_review's low-tier implement pass has produced 0-char output
  // on its final retry live. candidatesPath is a lazy getter (getConfig() isn't callable
  // at module-load time) -- where a {"mode":"split"} implement response writes its
  // sub-candidates back.
  // No emptyApproval (2026-08-28): a fulfillment source consumes an already-Strong-rated
  // candidate -- an empty draft there means "I couldn't produce this fix" (model gave up,
  // couldn't locate the code, or the code moved), not "there was nothing to do". With
  // emptyApproval those silently auto-closed with no branch and no human (see retired
  // AC-25, whose target had moved to this plugin). Without it, an empty draft is rejected
  // -> retried -> eventually blocked for a human. emptyApproval stays on the arch_discovery
  // / arch_import GENERATORS below, where "found zero real issues" is a valid common outcome.
  registerTaskSource('arch_review', {
    hygieneFamily: hygieneFamily('arch', { candidateDoc: true }),
    priority: taskPriority('arch_review', 70),
    next: () => nextCandidateFulfillmentTask(getConfig().archReviewCandidatesPath, 'arch_review'),
    candidateFulfillment: true,
    candidatesPath: () => getConfig().archReviewCandidatesPath,
    candidateDocTitle: '# Architecture Review Candidates',
    reasoningTier: 'high',
  });
  updateTaskSource('arch_review', { buildPlanPrompt: archReviewPlanPrompt, buildImplementPrompt: archReviewImplementPrompt });

  // arch_import_review -- the OTHER consumer of nextCandidateFulfillmentTask, against
  // arch_import's own candidates doc. Priority 71: every stage's own consumer outranks its
  // own generator. Shares arch_review's plan/implement prompt pair.
  //
  // 2026-09-04 (AC-8 incident): stamp promptContext.premiseEvidence at task-build time,
  // deterministically, against content the candidate already fetched -- cheap, synchronous,
  // no fresh grep. `groundingFields` threads it to the reviewer (review-time backstop for a
  // plain diff); `premiseCheck` is the harder gate, consulted by agent-manager core's
  // finalizeCandidateFulfillment right before a {"mode":"split"} response is honored, so a
  // false premise never fans out into child candidates the way AC-8 did.
  registerTaskSource('arch_import_review', {
    hygieneFamily: hygieneFamily('arch', { candidateDoc: true }),
    priority: taskPriority('arch_import_review', 71),
    next: () => {
      const task = nextCandidateFulfillmentTask(getConfig().archImportCandidatesPath, 'arch_import_review');
      if (task) task.promptContext.premiseEvidence = computePremiseEvidence(task);
      return task;
    },
    candidateFulfillment: true, // no emptyApproval -- see arch_review above
    candidatesPath: () => getConfig().archImportCandidatesPath,
    candidateDocTitle: '# Architecture Import Candidates',
    reasoningTier: 'high',
    groundingFields: ['premiseEvidence'],
    reviewGuidance: ARCH_IMPORT_REVIEW_PREMISE_GUIDANCE,
    premiseCheck: runPremiseCheck,
  });
  updateTaskSource('arch_import_review', { buildPlanPrompt: archReviewPlanPrompt, buildImplementPrompt: archReviewImplementPrompt });

  // arch_discovery -- generator. Custom apply: its implement pass outputs raw markdown
  // candidate write-ups, not Group B JSON, so without this apply-task.js's writeArtifact()
  // falls through to the generic JSON parser and every approved task fails apply.
  registerTaskSource('arch_discovery', {
    groundedPromptFiles: true,
    hygieneFamily: hygieneFamily('arch'),
    priority: taskPriority('arch_discovery', 80),
    next: () => nextArchDiscoveryTask({ getConfig, taskIdExistsInQueue }),
    apply: ({ implementResponse }) => {
      const { archReviewCandidatesPath } = getConfig();
      return applyArchDiscoveryCandidates({ implementResponse, candidatesPath: archReviewCandidatesPath });
    },
    emptyApproval: true,
    // 2026-09-17 (agent-manager's empty-approval-decision.js, needs-clarification
    // bd-1788787323412): explicit opt-in marking that this source's real implement
    // response is the shared "### AC-NNN" candidate-doc format (applyArchDiscoveryCandidates
    // just above parses exactly this), so a non-empty response that still parses to zero
    // candidates can be treated the same as an effectively-empty one -- deterministic
    // approve/block, no wasted majority vote on a draft whose apply outcome is already
    // knowable. Deliberately a SEPARATE flag from emptyApproval, not inferred from it --
    // deep_dive/project_search are also emptyApproval but do NOT use this format.
    candidateDocFormat: true,
    directToMain: true, // low-risk additive candidate-doc append -- commit straight to main, no throwaway branch
    reviewGuidance: ARCH_DISCOVERY_REVIEW_GUIDANCE,
    reportClass: 'benefit', // a surfaced, human-reviewed architecture candidate is a real outcome (system-report.js)
    // concept-candidate-grounding-gate-3e9bec: deterministic Check 0 on the write-up's
    // Files: line -- a path that resolves nowhere in this repo is a fabrication a blind
    // redraft only re-invents. arch_discovery had no post-implement check before this.
    postImplementCheck: runArchDiscoveryGroundingCheck,
  });
  updateTaskSource('arch_discovery', { buildPlanPrompt: archDiscoveryPlanPrompt, buildImplementPrompt: archDiscoveryImplementPrompt });

  // arch_import -- generator. Same raw-markdown apply, plus the import-coverage.json stamp.
  registerTaskSource('arch_import', {
    preValidateCitedPaths: true,
    hygieneFamily: hygieneFamily('arch'),
    priority: taskPriority('arch_import', 81),
    next: () => nextArchImportTask({ getConfig, taskIdExistsInQueue }),
    apply: ({ implementResponse, task }) => {
      const { archImportCandidatesPath, importCoveragePath } = getConfig();
      return applyArchImportCandidate({ implementResponse, candidatesPath: archImportCandidatesPath, importCoveragePath, task });
    },
    emptyApproval: true,
    candidateDocFormat: true, // see arch_discovery's own comment on this flag
    directToMain: true, // see arch_discovery
    reviewGuidance: ARCH_IMPORT_REVIEW_GUIDANCE,
    reportClass: 'benefit', // see arch_discovery
    // ADR-0022 Stage A4: arch_import's plan pass only proposes QUERY: terms; agent-manager's
    // local-draft.js greps its own repo for them between plan and implement and hands the
    // hits to the implement pass as grounding. On a genuine zero-hit search, skip the
    // implement call entirely (the model fabricates file paths instead of following the
    // "output nothing" instruction) -- an empty draft here auto-approves via emptyApproval.
    harnessSearch: 'archImport',
    skipImplementWhenNoHarnessHits: true,
    // 2026-09-05: 3 of 7 blocked arch_import tasks shared the exact shape
    // arch-import-premise-check.js already catches for its sibling arch_import_review --
    // a fabricated premise/file/line-number contradicting the real harness-fetched content
    // -- but that gate only runs at arch_import_review's split point, never here at
    // arch_import's own initial write-up. See arch-import-grounding-check.js's own header.
    postImplementCheck: runArchImportGroundingCheck,
  });
  updateTaskSource('arch_import', { buildPlanPrompt: archImportPlanPrompt, buildImplementPrompt: archImportImplementPrompt });
}

module.exports = {
  register,
  nextArchDiscoveryTask,
  allPendingArchDiscoveryTasks,
  nextArchImportTask,
  applyArchImportCandidate,
  loadGraph,
  selectBudgetedCommunityFiles,
  communityContentHash,
  readDirtySignals,
  clearDirtySignal,
  ARCH_DISCOVERY_CONTEXT_BUDGET_CHARS,
  ARCH_IMPORT_RETRY_COOLDOWN_MS,
};
