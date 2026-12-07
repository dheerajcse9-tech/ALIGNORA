"""Database connection (FR-16). One SQLAlchemy engine; each request gets its own session.

SQLite on a laptop needs no setup; online we use Neon Postgres. The same code runs on both.
Tables are created at start-up (`create_all`). `create_all` never changes a table that already exists, so a column
added later (users.profile, FR-27) is added here by hand if an older database lacks it.
"""

from collections.abc import Iterator

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import StaticPool


class Base(DeclarativeBase):
    pass


def make_engine(url: str):
    if url.startswith("postgres://"):  # Neon / Heroku style → SQLAlchemy with psycopg 3
        url = "postgresql+psycopg://" + url.removeprefix("postgres://")
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url.removeprefix("postgresql://")
    if url.startswith("sqlite"):
        memory = url in ("sqlite://", "sqlite:///:memory:")
        return create_engine(
            url,
            connect_args={"check_same_thread": False},
            poolclass=StaticPool if memory else None,  # one shared in-memory database for tests
        )
    return create_engine(url, pool_pre_ping=True)  # Neon closes idle connections; check before use


class Database:
    def __init__(self, url: str):
        self.engine = make_engine(url)
        self.Session = sessionmaker(self.engine, expire_on_commit=False)

    def create_tables(self) -> None:
        from . import models  # noqa: F401  (registers the tables)

        Base.metadata.create_all(self.engine)
        self._add_missing_columns()

    def _add_missing_columns(self) -> None:
        """A tiny migration: add columns that newer code expects to databases made before they existed."""
        have = {c["name"] for c in inspect(self.engine).get_columns("users")}
        if "profile" not in have:
            with self.engine.begin() as conn:
                conn.execute(text("ALTER TABLE users ADD COLUMN profile JSON"))

    def session(self) -> Iterator[Session]:
        with self.Session() as s:
            yield s
