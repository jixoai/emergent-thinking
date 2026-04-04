from __future__ import annotations

import sys
from pathlib import Path

from inspect_ai import Epochs, Task, task
from inspect_ai.model import GenerateConfig

TASKS_DIR = Path(__file__).resolve().parent
if str(TASKS_DIR) not in sys.path:
    sys.path.insert(0, str(TASKS_DIR))

from common import PROMPT_VARIANTS, build_samples, exact_next_move


def build_task(variant: str, epochs: int = 3, max_tokens: int = 180) -> Task:
    return Task(
        dataset=build_samples(variant),
        scorer=exact_next_move(),
        config=GenerateConfig(
            system_message=PROMPT_VARIANTS[variant],
            max_tokens=max_tokens,
            temperature=0.0,
        ),
        epochs=Epochs(epochs, reducer=["mean", "at_least_1"]) if epochs > 1 else 1,
        tags=["inspect-ai", "micro", "protocol", variant],
        name=f"protocol_micro_{variant}",
    )


@task
def protocol_micro_baseline(epochs: int = 3, max_tokens: int = 180) -> Task:
    return build_task("baseline", epochs=epochs, max_tokens=max_tokens)


@task
def protocol_micro_sequential(epochs: int = 3, max_tokens: int = 180) -> Task:
    return build_task("sequential", epochs=epochs, max_tokens=max_tokens)


@task
def protocol_micro_emergent(epochs: int = 3, max_tokens: int = 180) -> Task:
    return build_task("emergent", epochs=epochs, max_tokens=max_tokens)


@task
def protocol_micro_emergent_compact(epochs: int = 3, max_tokens: int = 180) -> Task:
    return build_task("emergent_compact", epochs=epochs, max_tokens=max_tokens)
