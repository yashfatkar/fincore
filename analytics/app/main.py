from decimal import Decimal
from typing import Annotated, Literal

from fastapi import FastAPI
from pydantic import AwareDatetime, BaseModel, BeforeValidator, Field

from . import calc, risk


def text_only(value):
    if not isinstance(value, str):
        raise ValueError('send amounts as text, for example "10.50"')
    return value


Money = Annotated[Decimal, BeforeValidator(text_only), Field(gt=0, max_digits=12, decimal_places=2)]
Balance = Annotated[Decimal, BeforeValidator(text_only), Field(ge=0, max_digits=12, decimal_places=2)]
Rate = Annotated[Decimal, BeforeValidator(text_only), Field(ge=0, le=100, max_digits=5, decimal_places=2)]


class Fee(BaseModel):
    amount: Money


class Interest(BaseModel):
    principal: Money
    annual_rate_percent: Rate
    days: int = Field(ge=0, le=3650)


class Entry(BaseModel):
    direction: Literal["credit", "debit"]
    amount: Money


class Statement(BaseModel):
    opening: Balance
    entries: list[Entry] = Field(max_length=1000)


class Record(BaseModel):
    id: str = Field(min_length=1, max_length=100)
    amount: Money


class Reconcile(BaseModel):
    ledger: list[Record] = Field(max_length=1000)
    provider: list[Record] = Field(max_length=1000)


class Transfer(Record):
    at: AwareDatetime


class Risk(BaseModel):
    transactions: list[Transfer] = Field(max_length=1000)


app = FastAPI(title="FinCore analytics")


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/calc/fee")
def fee(body: Fee):
    return {"fee": str(calc.fee(body.amount))}


@app.post("/calc/interest")
def interest(body: Interest):
    return {"interest": str(calc.simple_interest(body.principal, body.annual_rate_percent, body.days))}


@app.post("/calc/statement")
def statement(body: Statement):
    return {k: str(v) for k, v in calc.statement(body.opening, [(e.direction, e.amount) for e in body.entries]).items()}


@app.post("/calc/reconcile")
def reconcile(body: Reconcile):
    return calc.reconcile([(r.id, r.amount) for r in body.ledger],
                          [(r.id, r.amount) for r in body.provider])


@app.post("/risk/flags")
def risk_flags(body: Risk):
    return {"note": "Decision support only, not proof of fraud.", "flags": risk.flags(body.transactions)}
