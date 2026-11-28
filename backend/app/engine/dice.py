import random
import re

DICE_TERM_RE = re.compile(r"([+-]?)\s*(?:(\d+)d(\d+)(?:kh(\d+)|kl(\d+))?|(\d+))")


def roll_expression(expression: str, advantage_mode: str = "normal") -> dict:
    """Safely evaluate dice expressions like '1d20+5', '2d6+3', '4d6kh3' without eval."""
    cleaned = expression.strip().lower().replace(" ", "")
    if not cleaned:
        raise ValueError("Expressão de dado vazia")

    pos = 0
    terms: list[dict] = []
    total = 0

    while pos < len(cleaned):
        match = DICE_TERM_RE.match(cleaned, pos)
        if not match:
            raise ValueError(f"Expressão de dado inválida: {expression}")
        pos = match.end()

        sign_str, count_str, sides_str, kh_str, kl_str, flat_str = match.groups()
        sign = -1 if sign_str == "-" else 1

        if flat_str is not None:
            val = sign * int(flat_str)
            total += val
            terms.append({"type": "flat", "value": val})
            continue

        count = int(count_str)
        sides = int(sides_str)
        if count < 1 or count > 100 or sides < 2 or sides > 1000:
            raise ValueError("Quantidade ou lados de dados fora do limite permitido")

        # Handle advantage/disadvantage on a single d20 term
        if count == 1 and sides == 20 and advantage_mode in ("advantage", "disadvantage") and not kh_str and not kl_str:
            r1 = random.randint(1, 20)
            r2 = random.randint(1, 20)
            kept = max(r1, r2) if advantage_mode == "advantage" else min(r1, r2)
            total += sign * kept
            terms.append(
                {
                    "type": "dice",
                    "count": 1,
                    "sides": 20,
                    "rolls": [r1, r2],
                    "kept": [kept],
                    "sign": sign,
                    "advantage_mode": advantage_mode,
                    "is_crit": kept == 20,
                    "is_fumble": kept == 1,
                }
            )
            continue

        rolls = [random.randint(1, sides) for _ in range(count)]
        kept = list(rolls)
        if kh_str:
            k = min(int(kh_str), count)
            kept = sorted(rolls, reverse=True)[:k]
        elif kl_str:
            k = min(int(kl_str), count)
            kept = sorted(rolls)[:k]

        subtotal = sign * sum(kept)
        total += subtotal
        terms.append(
            {
                "type": "dice",
                "count": count,
                "sides": sides,
                "rolls": rolls,
                "kept": kept,
                "sign": sign,
                "is_crit": count == 1 and sides == 20 and kept[0] == 20,
                "is_fumble": count == 1 and sides == 20 and kept[0] == 1,
            }
        )

    return {
        "expression": expression,
        "advantage_mode": advantage_mode,
        "terms": terms,
        "total": total,
    }
