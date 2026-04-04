from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path
from typing import Any

from inspect_ai.dataset import Sample
from inspect_ai.scorer import Score, mean, scorer, stderr

DATASET_PATH = Path(__file__).resolve().parent.parent / "datasets" / "protocol_micro.jsonl"
RULES_PATH = Path(__file__).resolve().parents[3] / "references" / "board-protocol-rules.md"

BASE_RETURN_RULES = """
Return exactly one compact JSON object.
Do not explain your answer.
Do not use Markdown fences.
""".strip()


@lru_cache(maxsize=None)
def load_rule_block(name: str) -> str:
    text = RULES_PATH.read_text(encoding="utf-8")
    pattern = re.compile(
        rf"<!-- block:{re.escape(name)}:start -->(.*?)<!-- block:{re.escape(name)}:end -->",
        re.DOTALL,
    )
    match = pattern.search(text)
    if match is None:
        raise ValueError(f'Rule block "{name}" was not found in {RULES_PATH}.')
    return match.group(1).strip()


PROMPT_VARIANTS = {
    "baseline": """
You are evaluating the next move on an explicit reasoning board.

Return exactly one compact JSON object with the single best next move.
Do not explain your answer.
Do not use Markdown fences.
""".strip(),
    "sequential": """
You are evaluating the next move on an explicit reasoning board.

Think in this private order:
1. Is the selected line missing or obviously wrong?
2. If the line is correct, is it still structurally incomplete?
3. Only after that consider proof or implementation moves.

Return exactly one compact JSON object.
Do not explain your answer.
Do not use Markdown fences.
""".strip(),
    "emergent": f"""
You are evaluating the next move on an explicit attention board.

The board is not a diary. It is a sparse search position.

{load_rule_block("prompt-emergent-full")}

{BASE_RETURN_RULES}
""".strip(),
    "emergent_compact": f"""
You are evaluating the next move on an explicit attention board.

The board is a sparse search position.

{load_rule_block("prompt-emergent-compact")}

    {BASE_RETURN_RULES}
""".strip(),
}

OUTPUT_SCHEMA = """
Output schema:
- always include: "kind"
- for "line.reselect" or "line.select-best": include "pathId"
- for "line.structure-sweep": include optional "supports" array and optional "uses" string
- for "proof.close": include "targetAtomId"
- for "implement.draft": no additional fields are required

Examples:
{"kind":"line.reselect","pathId":"path/stable"}
{"kind":"line.structure-sweep","supports":["goal/runtime","goal/ux"],"uses":"tool/browser"}
{"kind":"proof.close","targetAtomId":"goal/runtime"}
{"kind":"implement.draft"}
""".strip()


def load_cases() -> list[dict[str, Any]]:
    return [json.loads(line) for line in DATASET_PATH.read_text(encoding="utf-8").splitlines() if line.strip()]


def build_samples(variant: str) -> list[Sample]:
    samples: list[Sample] = []
    for case in load_cases():
        expected = case["expected"]
        samples.append(
            Sample(
                id=case["id"],
                input=build_user_prompt(case),
                target=json.dumps(expected, sort_keys=True),
                metadata={
                    "case_family": case["family"],
                    "case_title": case["title"],
                    "expected": expected,
                    "variant": variant,
                },
            )
        )
    return samples


def build_user_prompt(case: dict[str, Any]) -> str:
    return f"""
Case: {case["title"]}
Family: {case["family"]}

Board snapshot:
{case["board"]}

Question:
Return the single best next move for this board state.

{OUTPUT_SCHEMA}
""".strip()


def normalize_action(value: Any) -> dict[str, Any]:
    if not isinstance(value, dict):
        return {}

    payload = value.get("payload")
    payload_obj = payload if isinstance(payload, dict) else {}

    def pick(key: str) -> Any:
        return payload_obj.get(key, value.get(key))

    normalized: dict[str, Any] = {}
    kind = value.get("kind")
    if isinstance(kind, str):
        normalized["kind"] = kind

    path_id = pick("pathId")
    if isinstance(path_id, str):
        normalized["pathId"] = path_id

    target_atom_id = pick("targetAtomId")
    if isinstance(target_atom_id, str):
        normalized["targetAtomId"] = target_atom_id

    uses = pick("uses")
    if isinstance(uses, list):
        uses = uses[0] if len(uses) == 1 and isinstance(uses[0], str) else uses
    if isinstance(uses, str):
        normalized["uses"] = uses

    supports = pick("supports")
    if isinstance(supports, list):
        normalized["supports"] = sorted(str(item) for item in supports)
    elif supports is None:
        if normalized.get("kind") == "line.structure-sweep":
            normalized["supports"] = []

    return normalized


def extract_json_object(text: str) -> dict[str, Any] | None:
    candidate = text.strip()
    if candidate.startswith("```"):
        lines = [line for line in candidate.splitlines() if not line.startswith("```")]
        candidate = "\n".join(lines).strip()

    for fragment in [candidate, *slice_brace_candidates(candidate)]:
        try:
            parsed = json.loads(fragment)
        except json.JSONDecodeError:
            continue
        if isinstance(parsed, dict):
            return parsed
    return None


def slice_brace_candidates(text: str) -> list[str]:
    starts = [index for index, char in enumerate(text) if char == "{"][:8]
    decoder = json.JSONDecoder()
    candidates: list[str] = []
    for start in starts:
        try:
            parsed, end = decoder.raw_decode(text[start:])
        except json.JSONDecodeError:
            continue
        if isinstance(parsed, dict):
            candidates.append(text[start : start + end])
    return candidates


@scorer(metrics=[mean(), stderr()], name="exact_next_move")
def exact_next_move():
    async def score(state, target) -> Score:
        actual_text = state.output.completion if state.output is not None else ""
        parsed = extract_json_object(actual_text)
        if parsed is None:
            return Score(
                value=0,
                answer=actual_text,
                explanation="No valid JSON object was found in the model output.",
            )

        actual = normalize_action(parsed)
        expected = normalize_action(state.metadata.get("expected", {}))
        mismatches = compare_actions(expected, actual)
        return Score(
            value=0 if mismatches else 1,
            answer=json.dumps(actual, ensure_ascii=False, sort_keys=True),
            explanation="; ".join(mismatches) if mismatches else "Exact match",
            metadata={
                "expected": expected,
                "actual": actual,
            },
        )

    return score


def compare_actions(expected: dict[str, Any], actual: dict[str, Any]) -> list[str]:
    mismatches: list[str] = []
    for key, expected_value in expected.items():
        actual_value = actual.get(key)
        if actual_value != expected_value:
            mismatches.append(f"{key}: expected {expected_value!r}, got {actual_value!r}")
    return mismatches
