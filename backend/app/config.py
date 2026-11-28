from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite+aiosqlite:///./dev.db"
    session_secret: str = "dev-insecure-secret-change-in-production"
    server_invite_code: str = "MESA55E"
    cookie_secure: bool = False
    session_ttl_days: int = 30
    five_etools_data_dir: str = "/app/data/5etools"
    static_dir: str = "static"


settings = Settings()
