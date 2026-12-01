"""
database.py — SQLite connection and SQLAlchemy session setup.

Connects to:
- models.py (imports `Base` to define database tables)
- main.py & seed.py (use `engine` to create tables and `get_db` / `SessionLocal` to query SQLite)
"""

import os
from sqlalchemy import create_engine, event
from sqlalchemy.orm import declarative_base, sessionmaker

# Store the SQLite database inside the backend/ folder regardless of where uvicorn is launched from
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATABASE_URL = f"sqlite:///{os.path.join(BASE_DIR, 'fireflies.db')}"

# `check_same_thread=False` allows FastAPI's async request threads to share the SQLite connection safely
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
)


@event.listens_for(engine, "connect")
def _enable_sqlite_foreign_keys(dbapi_connection, connection_record):
    """Enable SQLite foreign key constraints so cascading deletes work properly."""
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


# Factory for creating individual database sessions per API request
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Base class inherited by all ORM table classes in models.py
Base = declarative_base()


def get_db():
    """
    FastAPI dependency that opens a SQLite session for a single HTTP request
    and guarantees the connection closes once the response finishes.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
