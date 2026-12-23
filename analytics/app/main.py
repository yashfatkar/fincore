from fastapi import FastAPI

app = FastAPI(title="FinCore analytics")


@app.get("/health")
def health():
    return {"status": "ok"}
