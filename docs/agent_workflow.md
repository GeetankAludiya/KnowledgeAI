# Agent workflow

The LangGraph state machine uses typed fields for the question, transformed query, intent, chosen route, retrieved passages, retry count, model output and verified citations. Nodes run sequentially. Each field has a single writer at a time, so overwrite semantics are sufficient. The execution list is maintained outside state to avoid duplicate events on later turns.

```mermaid
flowchart TD
  Start --> validate --> classify --> rewrite --> route
  route -->|Knowledge, research, analysis| retrieve
  route -->|Explicit prefix| tool
  route -->|Blocked or unresolved| format
  tool -->|Calculated value, SQL or tool failure| format
  tool -->|Fetched web evidence| generate
  retrieve --> grade
  grade -->|Insufficient or another hop| correct --> retrieve
  grade -->|Exhausted| format
  grade -->|Relevant| generate
  generate --> verify
  verify -->|Pass| citations
  verify -->|Fail| repair --> citations
  citations --> format --> End
```

## Routing and memory

- Short follow-ups can inherit the last question. The latest four question-answer pairs and an extractive summary of older turns are bounded before prompting. Each turn resets the graph's answer and evidence fields.
- Research prompts can split into related questions. Comparison and summary prompts use the analysis route. Summaries of a selected document sample its first K passages, so increase K or inspect later pages separately.
- If evidence is weak, agentic mode retries with query terms and optionally capitalized candidate entities from the first result. A retry budget of 0–2 and a recursion limit of 32 bound execution. Correction is deterministic and can miss implicit relationships.
- Only a question beginning with a supported tool prefix can call a tool. No generated instruction, retrieved page or model draft can select an external action. SQL and arithmetic have dedicated result paths.
- A SQLite checkpointer persists per-node state. The application persists final turns separately and uses them for history. A later request starts a new turn. Automatic recovery of a half-finished HTTP stream is outside this release.

## Observable output

The streaming endpoint sends a thread ID, stage starts, step timings, draft tokens, recoveries and the final checked response. Draft tokens are provisional. Only the final response is committed to history. Cancellation is cooperative and may wait for a blocking model call. The explorer displays the path actually taken, including retries, tool results, timing and validation status. It does not expose private model reasoning.
