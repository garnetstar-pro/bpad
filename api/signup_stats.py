"""Print how many sign-ups each campaign brought and how many people stayed.

Run by hand, with a READ-ONLY connection string from the Azure portal:

    COSMOS_CONNECTION_STRING=... COSMOS_DATABASE=bpad-prod \\
        python signup_stats.py --since 2027-01-10

Prints counts only, never names or e-mails, and does not fetch note contents.
"""
import argparse
import os
from collections import defaultdict
from datetime import datetime, timedelta, timezone

RETURN_AFTER = timedelta(days=7)
# Younger accounts have not had a fair chance to come back yet.
MATURE_AFTER = timedelta(days=14)
NO_SOURCE = "(none)"
COLUMNS = ("signups", "verified", "wrote", "mature", "returned")


def _time(value: str) -> datetime:
    parsed = datetime.fromisoformat(value)
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def summarize(users, notes, now: datetime, since: datetime | None = None) -> dict[str, dict[str, int]]:
    """Count users per source. `users` and `notes` are plain Cosmos items."""
    notes_of = defaultdict(list)
    for n in notes:
        created = _time(n["created_at"])
        updated = _time(n["updated_at"]) if n.get("updated_at") else created
        notes_of[n["user_id"]].append((created, updated))

    table: dict[str, dict[str, int]] = {}
    for u in users:
        joined = _time(u["created_at"])
        if since and joined < since:
            continue
        own = notes_of[u["username"]]
        row = table.setdefault(u.get("source") or NO_SOURCE, dict.fromkeys(COLUMNS, 0))
        row["signups"] += 1
        row["verified"] += bool(u.get("email_verified"))
        # The first note is the welcome note bpad creates itself.
        row["wrote"] += len(own) > 1 or any(updated != created for created, updated in own)
        if now - joined >= MATURE_AFTER:
            row["mature"] += 1
            row["returned"] += any(max(times) - joined >= RETURN_AFTER for times in own)
    return table


def render(table: dict[str, dict[str, int]]) -> str:
    lines = [f"{'source':<18}" + "".join(f"{c:>10}" for c in COLUMNS)]
    for source, row in sorted(table.items()):
        lines.append(f"{source:<18}" + "".join(f"{row[c]:>10}" for c in COLUMNS))
    lines.append("")
    lines.append("wrote: a second note, or an edit. returned: wrote 7+ days after sign-up,")
    lines.append("out of 'mature' accounts (14+ days old). Deleted accounts are not counted.")
    return "\n".join(lines)


def _load(connection_string: str, database: str):
    from azure.cosmos import CosmosClient

    db = CosmosClient.from_connection_string(connection_string).get_database_client(database)

    def query(container: str, fields: str):
        sql = "SELECT " + ", ".join(f"c.{f}" for f in fields.split()) + " FROM c"
        return db.get_container_client(container).query_items(
            query=sql, enable_cross_partition_query=True)

    return (
        list(query("users", "username created_at email_verified source")),
        query("notes", "user_id created_at updated_at"),
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Sign-up statistics by campaign")
    parser.add_argument("--since", type=_time, help="only accounts created since YYYY-MM-DD")
    args = parser.parse_args()
    # Both required: the API's default database is dev, an easy mistake here.
    try:
        connection_string = os.environ["COSMOS_CONNECTION_STRING"]
        database = os.environ["COSMOS_DATABASE"]
    except KeyError as missing:
        parser.error(f"set {missing.args[0]}")
    users, notes = _load(connection_string, database)
    print(f"database: {database}")
    print(render(summarize(users, notes, datetime.now(timezone.utc), args.since)))


if __name__ == "__main__":
    main()
