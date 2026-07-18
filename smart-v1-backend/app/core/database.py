from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.core.config import settings

# Create the SQLAlchemy engine using the Neon URL from your .env file
engine = create_engine(settings.NEON_URL)

# Create a session factory
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# FastAPI dependency to get a database connection for each request
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()