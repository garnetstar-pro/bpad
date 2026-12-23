import logging
import os
from datetime import datetime, timedelta
from typing import Protocol
from urllib.parse import quote

_UPLOAD_TTL = timedelta(minutes=15)
_READ_TTL = timedelta(minutes=15)


class BlobStore(Protocol):
    def upload_url(self, blob_path: str, content_type: str) -> str: ...
    def read_url(self, blob_path: str) -> str: ...
    def delete(self, blob_path: str) -> None: ...
    def delete_strict(self, blob_path: str) -> None: ...  # raises unless the blob is gone
    def list_paths(self, user_id: str) -> list[str]: ...


def _own_paths(user_id: str, paths) -> list[str]:
    """Keep only `<user_id>/<image id>`. A username may contain a slash, so the
    prefix "a/" also matches the blobs of a user called "a/b"."""
    prefix = f"{user_id}/"
    return [p for p in paths if p.startswith(prefix) and "/" not in p[len(prefix):]]


class InMemoryBlobStore:
    """No-op blob store (fallback when BLOB_CONNECTION_STRING is unset; used by tests)."""

    def __init__(self) -> None:
        self.deleted: list[str] = []
        self.issued: list[str] = []  # paths an upload URL was handed out for

    def upload_url(self, blob_path: str, content_type: str) -> str:
        self.issued.append(blob_path)
        return f"memory://{blob_path}?mode=upload"

    def read_url(self, blob_path: str) -> str:
        return f"memory://{blob_path}?mode=read"

    def delete(self, blob_path: str) -> None:
        self.deleted.append(blob_path)
        if blob_path in self.issued:
            self.issued.remove(blob_path)

    def delete_strict(self, blob_path: str) -> None:
        self.delete(blob_path)

    def list_paths(self, user_id: str) -> list[str]:
        return _own_paths(user_id, self.issued)


class AzureBlobStore:
    """Private-container blob store issuing short-lived SAS URLs (Azure Blob Storage)."""

    def __init__(self, connection_string: str, container: str = "note-images") -> None:
        self._cs = connection_string
        self._container_name = container
        self._service = None

    def _svc(self):
        if self._service is None:
            from azure.storage.blob import BlobServiceClient
            from azure.core.exceptions import ResourceExistsError

            self._service = BlobServiceClient.from_connection_string(self._cs)
            try:
                self._service.create_container(self._container_name)  # private by default
            except ResourceExistsError:
                pass  # already exists
        return self._service

    def _sas(self, blob_path: str, permission, ttl: timedelta) -> str:
        from azure.storage.blob import generate_blob_sas

        svc = self._svc()
        token = generate_blob_sas(
            account_name=svc.account_name,
            container_name=self._container_name,
            blob_name=blob_path,
            account_key=svc.credential.account_key,
            permission=permission,
            expiry=datetime.utcnow() + ttl,
        )
        base = svc.url.rstrip("/")
        return f"{base}/{self._container_name}/{quote(blob_path, safe='/')}?{token}"

    def upload_url(self, blob_path: str, content_type: str) -> str:
        from azure.storage.blob import BlobSasPermissions

        return self._sas(blob_path, BlobSasPermissions(create=True, write=True), _UPLOAD_TTL)

    def read_url(self, blob_path: str) -> str:
        from azure.storage.blob import BlobSasPermissions

        return self._sas(blob_path, BlobSasPermissions(read=True), _READ_TTL)

    def delete(self, blob_path: str) -> None:
        client = self._svc().get_blob_client(self._container_name, blob_path)
        try:
            client.delete_blob()
        except Exception:
            pass  # best-effort: a missing blob is already the desired state

    def delete_strict(self, blob_path: str) -> None:
        from azure.core.exceptions import ResourceNotFoundError

        client = self._svc().get_blob_client(self._container_name, blob_path)
        try:
            client.delete_blob(delete_snapshots="include")
        except ResourceNotFoundError:
            pass

    def list_paths(self, user_id: str) -> list[str]:
        container = self._svc().get_container_client(self._container_name)
        return _own_paths(user_id, container.list_blob_names(name_starts_with=f"{user_id}/"))


def get_blob_store() -> BlobStore:
    cs = os.environ.get("BLOB_CONNECTION_STRING")
    if cs:
        return AzureBlobStore(cs, container=os.environ.get("IMAGES_CONTAINER", "note-images"))
    logging.warning(
        "BLOB_CONNECTION_STRING is not set - image blobs use an in-memory no-op store."
    )
    return InMemoryBlobStore()
