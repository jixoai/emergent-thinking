from __future__ import annotations

import asyncio
import sys
from pathlib import Path
from types import SimpleNamespace

ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from tasks.common import (
    PROMPT_VARIANTS,
    build_samples,
    exact_next_move,
    extract_json_object,
    load_rule_block,
    normalize_action,
)
from tasks.protocol_micro import (
    protocol_micro_baseline,
    protocol_micro_emergent,
    protocol_micro_emergent_compact,
    protocol_micro_sequential,
)


def test_build_samples_loads_protocol_dataset() -> None:
    samples = build_samples("emergent")
    assert len(samples) == 16
    assert samples[0].id == "reselect_stable_beats_risky"


def test_normalize_action_treats_missing_structure_supports_as_empty() -> None:
    assert normalize_action({"kind": "line.structure-sweep", "uses": "tool/browser"}) == {
        "kind": "line.structure-sweep",
        "supports": [],
        "uses": "tool/browser",
    }


def test_extract_json_object_accepts_fenced_payload() -> None:
    parsed = extract_json_object(
        """```json
{"kind":"line.reselect","pathId":"path/stable"}
```"""
    )
    assert parsed == {"kind": "line.reselect", "pathId": "path/stable"}


def test_exact_next_move_scores_semantic_match() -> None:
    scorer = exact_next_move()
    state = SimpleNamespace(
        output=SimpleNamespace(completion='{"kind":"proof.close","targetAtomId":"goal/runtime"}'),
        metadata={"expected": {"kind": "proof.close", "targetAtomId": "goal/runtime"}},
    )
    score = asyncio.run(scorer(state, None))
    assert score.value == 1


def test_exact_next_move_rejects_wrong_move() -> None:
    scorer = exact_next_move()
    state = SimpleNamespace(
        output=SimpleNamespace(completion='{"kind":"implement.draft"}'),
        metadata={"expected": {"kind": "proof.close", "targetAtomId": "goal/runtime"}},
    )
    score = asyncio.run(scorer(state, None))
    assert score.value == 0


def test_task_builders_expose_consistent_dataset_size() -> None:
    assert len(protocol_micro_baseline().dataset) == 16
    assert len(protocol_micro_sequential().dataset) == 16
    assert len(protocol_micro_emergent().dataset) == 16
    assert len(protocol_micro_emergent_compact().dataset) == 16


def test_emergent_prompt_spells_out_exact_structure_sweep_rules() -> None:
    prompt = PROMPT_VARIANTS["emergent"]
    assert load_rule_block("prompt-emergent-full") in prompt
    assert '"supports":[]' in prompt
    assert '"uses":"tool/default"' in prompt


def test_emergent_compact_prompt_keeps_exact_sweep_rules() -> None:
    prompt = PROMPT_VARIANTS["emergent_compact"]
    assert load_rule_block("prompt-emergent-compact") in prompt
    assert '"supports":[]' in prompt
    assert '"tool/default"' in prompt
