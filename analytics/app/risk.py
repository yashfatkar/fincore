"""Rule-based alerts. A flag helps a human decide. It is NOT proof of fraud."""
from datetime import timedelta
from decimal import Decimal


def flags(transactions: list) -> list[dict]:
    ordered = sorted(transactions, key=lambda t: t.at)
    result = []
    for i, t in enumerate(ordered):
        earlier = ordered[:i]
        reasons = []
        recent = [p for p in earlier if t.at - p.at <= timedelta(minutes=10)]
        if len(recent) >= 4:
            reasons.append("velocity: 5 or more transfers in 10 minutes")
        if t.amount >= Decimal("50000"):
            reasons.append("large amount")
        if len(earlier) >= 3:
            average = sum(p.amount for p in earlier) / len(earlier)
            if t.amount > average * 5:
                reasons.append("unusual: more than 5 times the earlier average")
        if reasons:
            result.append({"id": t.id, "reasons": reasons})
    return result
