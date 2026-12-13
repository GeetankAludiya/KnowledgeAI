# Guided code reading

1. Run the sample tour in [the user guide](user_guide.md). Check one cited answer against its original file.
2. Read [the pipeline](rag_pipeline.md) and open backend/app/retrieval.py. Recalculate the fused score from two component ranks in the playground.
3. Follow [the graph](agent_workflow.md) through an ordinary question, an ambiguous request and a calculator call. Compare the actual paths in the explorer.
4. Read backend/tests/test_api.py. Identify the owner and base checks that prevent a foreign session from reading an existing thread.
5. Reproduce the short [evaluation](evaluation.md). Inspect the two dense-only misses and write independently phrased test questions before tuning.
6. Use [the glossary](terminology.md) to review definitions and [the interview guide](interview_questions.md) to explain the trade-offs without overstating guarantees.
