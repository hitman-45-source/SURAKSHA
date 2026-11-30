from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import BACKEND_DIR, settings


def _resolve_db_url(raw_url: str) -> str:
    if raw_url.startswith("sqlite:///./"):
        rel = raw_url.replace("sqlite:///./", "", 1)
        return f"sqlite:///{(BACKEND_DIR / rel).as_posix()}"
    return raw_url


SQLALCHEMY_DATABASE_URL = _resolve_db_url(settings.database_url)

connect_args = {"check_same_thread": False} if SQLALCHEMY_DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args=connect_args, future=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
