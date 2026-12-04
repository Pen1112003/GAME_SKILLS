# AGENTS.md — Project Rules & Token-Efficiency Guidelines

## 1. Repository & GitHub Project
- **Repository**: `Pen1112003/GAME_SKILLS` (`https://github.com/Pen1112003/GAME_SKILLS.git`)
- **GitHub Project**: `#22` (`https://github.com/users/Pen1112003/projects/22`, owner: `Pen1112003`)

### GitHub Workflow (`gh` CLI)
1. **One Issue per Task**: Work on one GitHub Issue at a time. Read its requirements and acceptance criteria first (`gh issue view <num> --repo Pen1112003/GAME_SKILLS`).
2. **Branching & Commits**: Create a focused branch `feat/#<issue>-<short-slug>` (or `fix/#<issue>-...`). Keep commits atomic and scoped to the issue.
3. **Project Board Sync**: Add/update the issue/PR status on Project `#22` (`gh project item-list 22 --owner Pen1112003`, `gh project item-edit ...`).
4. **PR & Closure**: Open a concise PR linking `Closes #<issue>` and summarize verified checks only.

---

## 2. Token & Context Efficiency (Strict)
1. **Locate Before Reading**: Always search with `rg` / `grep` first to find exact files and line numbers. Read only the needed slice (`StartLine`–`EndLine`, <= 150 lines). Never read entire large files, logs, or generated assets.
2. **Targeted Skill Activation**: Do not scan `.gemini/skills/` or `.agents/skills/` broadly. Activate only the 1–2 skills directly relevant to the current task (e.g., `game-development`, `unity-developer`, `threejs-skills`, `godot-gdscript-patterns`).
3. **Offload Heavy Exploration**: Delegate broad codebase surveys or multi-file research to the `research` subagent so the main conversation context stays small.
4. **Concise Output**: Keep responses brief. Never paste full file contents or verbose build/test logs—report only key outcomes, file links, and failures.
5. **Session Hygiene**: Start a fresh session or recommend `/compact` after completing an Issue/Milestone or when context grows long.

---

## 3. Verification & Quality Gates
- Run the relevant lint, typecheck, unit test, or build command for the active stack after the final edit and before reporting an Issue as done.
- Never claim checks passed without running them after the final change.
- Keep `.gemini/skills/` and `.agents/skills` symlink intact; do not commit temporary scratch files or `.DS_Store`.
