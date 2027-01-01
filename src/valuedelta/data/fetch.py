"""Direct file retrieval into an immutable local cache with a hash manifest."""

from __future__ import annotations

import gzip
import hashlib
import json
import threading
import time
import urllib.error
import urllib.request
from collections.abc import Iterable
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from pathlib import Path

from pydantic import BaseModel, ConfigDict

AGENT = "valuedelta-research/0.1"
_lock = threading.Lock()


class Source(BaseModel):
    """One retrievable file and the original publication it reproduces."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    source_id: str
    original_url: str
    retrieval_url: str
    filename: str
    form: str | None = None
    accession: str | None = None
    public_as_of: str | None = None
    reuse: str = "facts-only"


class Retrieval(BaseModel):
    source: Source
    sha256: str
    size: int
    retrieved_at: str


def archive_url(original: str, timestamp: str) -> str:
    """Address of the unmodified archived bytes of a public file."""
    return f"https://web.archive.org/web/{timestamp}id_/{original}"


def digest(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as handle:
        while block := handle.read(1 << 20):
            h.update(block)
    return h.hexdigest()


class Cache:
    """Files are written once; a changed file is an error rather than an update."""

    def __init__(self, root: Path) -> None:
        self.root = root
        self.manifest_path = root / "manifest.json"
        root.mkdir(parents=True, exist_ok=True)

    def manifest(self) -> dict[str, Retrieval]:
        if not self.manifest_path.exists():
            return {}
        raw = json.loads(self.manifest_path.read_text())
        return {k: Retrieval.model_validate(v) for k, v in raw.items()}

    def _record(self, item: Retrieval) -> None:
        with _lock:
            entries = self.manifest()
            entries[item.source.source_id] = item
            body = {k: v.model_dump() for k, v in sorted(entries.items())}
            temporary = self.manifest_path.with_suffix(".tmp")
            temporary.write_text(json.dumps(body, indent=1))
            temporary.replace(self.manifest_path)

    def path(self, source_id: str) -> Path:
        item = self.manifest()[source_id]
        path = self.root / item.source.filename
        if digest(path) != item.sha256:
            raise ValueError(f"cached file changed: {source_id}")
        return path

    def fetch(self, source: Source, attempts: int = 5, timeout: float = 90) -> Path:
        target = self.root / source.filename
        known = self.manifest().get(source.source_id)
        if known and target.exists() and target.stat().st_size == known.size:
            return target
        target.parent.mkdir(parents=True, exist_ok=True)
        partial = target.with_name(target.name + ".part")
        request = urllib.request.Request(source.retrieval_url, headers={"User-Agent": AGENT})
        for attempt in range(attempts):
            try:
                with (
                    urllib.request.urlopen(request, timeout=timeout) as response,
                    partial.open("wb") as out,
                ):
                    expected = response.headers.get("Content-Length")
                    while block := response.read(1 << 18):
                        out.write(block)
                    encoded = response.headers.get("Content-Encoding") == "gzip"
                if expected and partial.stat().st_size != int(expected):
                    raise OSError("short read")
                if encoded:
                    partial.write_bytes(gzip.decompress(partial.read_bytes()))
                break
            except urllib.error.HTTPError as error:
                if error.code in (401, 403, 404, 451):
                    raise
                time.sleep(4 * 2**attempt)
            except OSError:
                time.sleep(4 * 2**attempt)
        else:
            raise OSError(f"retrieval failed: {source.source_id}")
        partial.replace(target)
        self._record(
            Retrieval(
                source=source,
                sha256=digest(target),
                size=target.stat().st_size,
                retrieved_at=datetime.now(UTC).isoformat(timespec="seconds"),
            )
        )
        return target

    def fetch_all(self, sources: Iterable[Source], workers: int = 3) -> dict[str, str]:
        """Retrieve several files with low concurrency; return failures by id."""
        failures: dict[str, str] = {}

        def one(source: Source) -> None:
            try:
                self.fetch(source)
            except (OSError, ValueError) as error:
                failures[source.source_id] = str(error)

        with ThreadPoolExecutor(workers) as pool:
            list(pool.map(one, sources))
        return failures
