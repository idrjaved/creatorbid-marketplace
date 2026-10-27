# Copilot issue queue setup

The `ai-issue-queue.yml` workflow checks for queued issues every six hours and
can also be run manually from **Actions → Dispatch queued issue to Copilot →
Run workflow**. It dispatches only the oldest open issue labeled `ai-queue`,
and skips the run if an open issue already has `ai-in-progress`. After GitHub
accepts the Copilot task, the workflow removes `ai-queue` and adds
`ai-in-progress`.

## Required credential

The workflow uses GitHub's documented
[Start a task REST API](https://docs.github.com/rest/agent-tasks/agent-tasks#start-a-task)
(`POST /agents/repos/{owner}/{repo}/tasks`). This starts a Copilot cloud agent
task with the issue details and requests a pull request; it does not use the
ordinary issue-assignee endpoint.

The workflow grants `GITHUB_TOKEN` only `contents: read` (to check out the
script) and `issues: write` (to inspect issues and update queue labels). It
cannot start the Copilot task: GitHub documents that this endpoint does not
support GitHub App installation access tokens, which includes the Actions
`GITHUB_TOKEN`.

To enable dispatch:

1. Confirm the account whose token is used has a Copilot Business or Copilot
   Enterprise subscription; GitHub currently documents this endpoint as
   available only on those plans.
2. Create a fine-grained personal access token limited to this repository,
   with **Agent tasks: read and write** repository permission. Do not use a
   classic token or grant broad repository permissions.
3. Add it as the repository Actions secret `COPILOT_AGENT_TOKEN` in
   **Settings → Secrets and variables → Actions**.
4. Add the `ai-queue` label to an open issue, then run the workflow manually
   from the `main` branch to verify setup. Later runs remain serialized to
   avoid overlapping assignments.

If the token is absent, expired, lacks the required permission, or the account
does not meet the plan requirement, the workflow fails with an explicit error
and does not fall back to assigning the `Copilot` bot through the ordinary
issues API. Until the secret is configured, queue handling must be done
manually. The task creates a pull request for review but this workflow never
merges pull requests, approves reviews, modifies production secrets, or
deploys.

## Behavior and permissions

- The workflow requires `contents: read` to check out its script and
  `issues: write` on `GITHUB_TOKEN` to read issues and update queue labels. It
  has no pull-request or deployment permissions.
- The fine-grained token is used only for the documented Copilot task API.
- A task accepted by GitHub is treated as dispatched. The issue is then marked
  `ai-in-progress`; failures to start a task leave the queue labels unchanged.
- The workflow requests a pull request based on `main`. Review and merge remain
  human-controlled.
