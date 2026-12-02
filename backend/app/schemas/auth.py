"""Request and response models for /api/auth (log in, sign up, refresh, log out, me)."""
import re
from datetime import datetime

from pydantic import BaseModel, Field, field_validator

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
NAME_MAX = 80
EMAIL_MAX = 254
PASSWORD_MIN = 8
PASSWORD_MAX_BYTES = 72  # bcrypt only reads the first 72 bytes


def _email(value: str) -> str:
    value = (value or "").strip().lower()
    if len(value) > EMAIL_MAX or not EMAIL_RE.match(value):
        raise ValueError("Please enter a valid email.")
    return value


class SignupRequest(BaseModel):
    name: str = Field(max_length=200)
    email: str = Field(max_length=400)
    password: str = Field(max_length=400)

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = " ".join(v.split())
        if not v:
            raise ValueError("Please enter your name.")
        if len(v) > NAME_MAX:
            raise ValueError(f"Name must be at most {NAME_MAX} characters.")
        return v

    @field_validator("email")
    @classmethod
    def _check_email(cls, v: str) -> str:
        return _email(v)

    @field_validator("password")
    @classmethod
    def _password(cls, v: str) -> str:
        if len(v) < PASSWORD_MIN:
            raise ValueError(f"Password must be at least {PASSWORD_MIN} characters.")
        if len(v.encode("utf-8")) > PASSWORD_MAX_BYTES:
            raise ValueError("Password is too long (at most 72 characters).")
        return v


class LoginRequest(BaseModel):
    email: str = Field(max_length=400)
    password: str = Field(min_length=1, max_length=400)

    @field_validator("email")
    @classmethod
    def _check_email(cls, v: str) -> str:
        return _email(v)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=20, max_length=200)


class UserOut(BaseModel):
    id: str
    name: str
    email: str
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int  # access token lifetime in seconds
    user: UserOut


class OkResponse(BaseModel):
    ok: bool = True
