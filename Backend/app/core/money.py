from __future__ import annotations

import re
from decimal import Decimal

from pydantic import BeforeValidator, Field
from typing import Annotated


def exact_money(value: object) -> Decimal:
    if not isinstance(value, str) or not re.fullmatch(
        r"(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,2})?", value
    ):
        raise ValueError(
            "Provide a positive monetary amount as a decimal string with up to two fractional digits."
        )
    return Decimal(value)


Money = Annotated[
    Decimal,
    BeforeValidator(exact_money),
    Field(gt=0, max_digits=12, decimal_places=2),
]
