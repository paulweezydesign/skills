---
name: codex-cli-prompt-enhancer
description: Enhance and rewrite draft prompts into clear, structured, high-quality prompts for Codex CLI (codex-5.2). Use when a user provides a rough prompt and wants it improved for Codex CLI tasks such as code changes, analysis, debugging, planning, or automation.
---

# Codex CLI Prompt Enhancer

## Overview

Transform a raw or messy prompt into a precise, executable Codex CLI prompt with clear goals, constraints, inputs, and success criteria.

## Workflow

### 1) Parse the input
- Identify the core goal, deliverables, constraints, and target repo or environment.
- Extract any required tools, file paths, or formats the user already specified.
- Note any implicit success criteria (tests, outputs, validations).

### 2) Detect gaps
- List missing details that block execution (repo path, file names, required output format).
- Decide whether to ask questions or proceed with minimal assumptions.
- Keep assumptions explicit and minimal.

### 3) Enhance and structure
- Rewrite in imperative voice and remove ambiguity.
- Add a concise structure: Objective, Context, Inputs, Constraints, Required Outputs, Validation.
- Preserve all user constraints verbatim; do not invent new requirements.
- Convert vague requests into measurable outcomes where possible.

### 4) Output the enhanced prompt
- Provide only the enhanced prompt unless the user asked for analysis.
- Include a short Questions or Assumptions section only if needed.

## Prompt Template (default)

Use this template and adjust sections as needed:

```
Title: <short action-oriented title>

Objective
- <single-sentence goal>

Context
- <repo/app context, environment, versions>

Inputs
- <files, snippets, data, URLs, constraints given>

Constraints
- <must/avoid/do-not list>

Required Outputs
- <files to change/create, behaviors, UI requirements>

Validation
- <tests/commands/checks to run or verify>

Questions (only if blocking)
- <missing details needed to proceed>

Assumptions (only if used)
- <explicit assumptions made>
```

## Codex CLI-Specific Additions (only when relevant)

- Specify search/edit tactics (use `rg` for search; prefer `apply_patch` for small edits).
- Call out safe change handling (avoid destructive commands; do not revert unrelated changes).
- Request tests or verification steps if success depends on them.
- Require file-path references in explanations when code changes are produced.
- Respect any sandbox/approval/network constraints explicitly provided by the user.

## Quality Checklist

- Preserve all original requirements and constraints.
- Remove redundancy and ambiguity.
- Add clear acceptance criteria or validation steps.
- Keep output concise and scannable.
- Do not add new scope or features not in the input.
