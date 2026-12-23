"""Money maths with Decimal. Rounding rule: half up, to 2 decimals (paise)."""
from decimal import Decimal, ROUND_HALF_UP

PAISE = Decimal("0.01")


def money(value: Decimal) -> Decimal:
    return value.quantize(PAISE, rounding=ROUND_HALF_UP)


def fee(amount: Decimal) -> Decimal:
    """Practice rule: 0.5% fee, minimum 1.00, maximum 100.00."""
    return money(min(max(amount * Decimal("0.005"), Decimal("1")), Decimal("100")))


def simple_interest(principal: Decimal, annual_rate_percent: Decimal, days: int) -> Decimal:
    """Simple interest on a 365-day year. Round only once, at the end."""
    return money(principal * annual_rate_percent * days / Decimal("36500"))


def statement(opening: Decimal, entries: list[tuple[str, Decimal]]) -> dict:
    credits = sum((a for d, a in entries if d == "credit"), Decimal("0"))
    debits = sum((a for d, a in entries if d == "debit"), Decimal("0"))
    return {"opening": money(opening), "credits": money(credits),
            "debits": money(debits), "closing": money(opening + credits - debits)}


def reconcile(ledger: list[tuple[str, Decimal]], provider: list[tuple[str, Decimal]]) -> dict:
    """Compare our records with the payment provider's records by event id."""
    def index(rows):
        seen, repeated = {}, set()
        for key, amount in rows:
            if key in seen:
                repeated.add(key)
            seen[key] = amount
        return seen, repeated

    ours, our_repeats = index(ledger)
    theirs, their_repeats = index(provider)
    return {
        "missing_in_ledger": sorted(theirs.keys() - ours.keys()),
        "missing_at_provider": sorted(ours.keys() - theirs.keys()),
        "amount_mismatch": sorted(k for k in ours.keys() & theirs.keys() if ours[k] != theirs[k]),
        "duplicates": sorted(our_repeats | their_repeats),
    }
