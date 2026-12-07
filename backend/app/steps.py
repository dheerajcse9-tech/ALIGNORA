"""FR-26: record each real pipeline step as it happens, so the screen can show the agents at work.

Every step reports "working" when it starts and "done" / "skipped" / "failed" when it ends, with a real result
in plain words ("Found 9 points", "0 fake quotes rejected"). Nothing here is timed or invented: if a step did not
run, it says so.
"""

import time
from collections.abc import Callable

from .schemas import Step, StepId

Emit = Callable[[Step], None]

# Display names for the model families we use (the exact model id is in the config).
_FAMILIES = {"gemma": "Gemma (Google)", "deepseek": "DeepSeek", "glm": "GLM (Zhipu)"}


def model_name(model_id: str) -> str:
    for prefix, name in _FAMILIES.items():
        if model_id.lower().startswith(prefix):
            return name
    return model_id


def plural(n: int, word: str, many: str | None = None) -> str:
    return f"{n} {word if n == 1 else many or word + 's'}"


class Tracker:
    """Collects the steps of one review and passes each change to `emit` (the live stream), if any."""

    def __init__(self, emit: Emit | None = None) -> None:
        self.emit = emit
        self.steps: dict[StepId, Step] = {}  # keeps the order in which steps started
        self._started: dict[StepId, float] = {}

    def _send(self, step: Step) -> None:
        self.steps[step.id] = step
        if self.emit:
            try:
                self.emit(step)
            except Exception:  # a closed browser tab must never break the review
                self.emit = None

    def start(self, id: StepId, model: str | None = None) -> None:
        self._started[id] = time.perf_counter()
        self._send(Step(id=id, status="working", model=model_name(model) if model else None))

    def end(self, id: StepId, detail: str, status: str = "done", model: str | None = None) -> None:
        began = self._started.get(id)
        secs = round(time.perf_counter() - began, 1) if began is not None else None
        before = self.steps.get(id)
        name = model_name(model) if model else before.model if before else None
        self._send(Step(id=id, status=status, detail=detail, model=name, secs=secs))

    def skip(self, id: StepId, detail: str) -> None:
        self._send(Step(id=id, status="skipped", detail=detail))

    def result(self) -> list[Step]:
        return list(self.steps.values())
