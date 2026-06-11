from botocore.exceptions import ClientError
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import ENVIRONMENTS, is_read_only, table_name_for
from app.routers import migrate, templates

app = FastAPI(title="NTF Email Template Manager", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(ClientError)
async def boto_client_error_handler(_: Request, exc: ClientError) -> JSONResponse:
    code = exc.response.get("Error", {}).get("Code", "")
    msg = exc.response.get("Error", {}).get("Message", str(exc))
    status = {
        "ResourceNotFoundException": 404,
        "AccessDeniedException": 403,
        "ValidationException": 400,
        "ConditionalCheckFailedException": 409,
    }.get(code, 502)
    return JSONResponse(status_code=status, content={"detail": f"{code}: {msg}"})


@app.get("/api/envs")
def list_envs():
    return [
        {"id": env, "table": table_name_for(env), "read_only": is_read_only(env)}
        for env in ENVIRONMENTS
    ]


@app.get("/api/health")
def health():
    return {"ok": True}


app.include_router(templates.router)
app.include_router(migrate.router)
