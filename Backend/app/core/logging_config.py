from __future__ import annotations

import json
import logging
import logging.config
from datetime import datetime, timezone


class BoardlyJsonFormatter(logging.Formatter):
    SAFE_FIELDS = (
        "request_id",
        "route_template",
        "status",
        "duration_ms",
        "event_category",
        "outcome",
        "error_type",
        "expired_limit_records",
        "expired_sessions",
    )

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, object] = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "event": record.getMessage(),
        }
        for field in self.SAFE_FIELDS:
            value = getattr(record, field, None)
            if value is not None:
                payload[field] = value
        return json.dumps(payload, separators=(",", ":"), ensure_ascii=True)


def configure_logging() -> None:
    logging.config.dictConfig(
        {
            "version": 1,
            "disable_existing_loggers": False,
            "formatters": {
                "boardly_json": {"()": BoardlyJsonFormatter},
            },
            "handlers": {
                "boardly_console": {
                    "class": "logging.StreamHandler",
                    "stream": "ext://sys.stdout",
                    "formatter": "boardly_json",
                },
            },
            "loggers": {
                "boardly.http": {
                    "handlers": ["boardly_console"],
                    "level": "INFO",
                    "propagate": False,
                },
                "boardly.auth": {
                    "handlers": ["boardly_console"],
                    "level": "INFO",
                    "propagate": False,
                },
                "boardly.maintenance": {
                    "handlers": ["boardly_console"],
                    "level": "INFO",
                    "propagate": False,
                },
            },
        }
    )
