import os


os.environ["DATABASE_URL"] = "sqlite://"
os.environ["SECRET_KEY"] = "pytest-only-secret"
os.environ["JWT_SECRET_KEY"] = "pytest-only-jwt-secret"
