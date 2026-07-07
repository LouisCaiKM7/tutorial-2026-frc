# wpilib-orchestrator

Placeholder — not yet implemented. This is the separate, non-Next.js Node service described
in `ARCHITECTURE.md` §4: issues short-lived auth tokens, tracks `(studentId, lessonId) ->
container`, and reverse-proxies both the code-server iframe traffic and the HALSimWS
WebSocket to each student's container.

Owned by the **WPILib Embed Coding Agent** (`feat/wpilib-embed`, see `AGENTS.md`), which
does not start until the Day-0 spike (`spike/wpilib-container-day0`) returns viable or
viable-with-caveats. Do not build real orchestrator logic here before that gate clears.
