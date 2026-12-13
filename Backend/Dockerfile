FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app \
    BOARDLY_VERIFICATION_STORAGE_DIR=/app/private_verification_documents \
    BOARDLY_PROPERTY_MEDIA_DIR=/app/private_property_media

WORKDIR /app

RUN groupadd --system boardly && useradd --system --gid boardly --home-dir /app boardly
COPY Requirements.txt ./
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r Requirements.txt

COPY app ./app
COPY migrations ./migrations
COPY alembic.ini ./alembic.ini
RUN mkdir -p /app/private_verification_documents /app/private_property_media \
    && chown -R boardly:boardly /app
USER boardly

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/ready')" || exit 1
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
