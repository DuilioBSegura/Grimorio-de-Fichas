import copy
import re
import unicodedata

TARGET_2024_SOURCES = {"XPHB", "XDMG", "XMM"}


def make_slug(name: str, source: str = "XPHB") -> str:
    raw = f"{name}-{source}".lower()
    normalized = unicodedata.normalize("NFKD", raw).encode("ascii", "ignore").decode("ascii")
    slug = re.sub(r"[^a-z0-9]+", "-", normalized).strip("-")
    return slug


def _apply_single_mod(target: dict, prop: str, instruction: dict | list) -> None:
    items = instruction if isinstance(instruction, list) else [instruction]
    for mod in items:
        if not isinstance(mod, dict):
            continue
        mode = mod.get("mode")
        if mode == "appendArr":
            if not isinstance(target.get(prop), list):
                target[prop] = []
            val = mod.get("items")
            if isinstance(val, list):
                target[prop].extend(copy.deepcopy(val))
            elif val is not None:
                target[prop].append(copy.deepcopy(val))
        elif mode == "prependArr":
            if not isinstance(target.get(prop), list):
                target[prop] = []
            val = mod.get("items")
            if isinstance(val, list):
                target[prop] = copy.deepcopy(val) + target[prop]
            elif val is not None:
                target[prop].insert(0, copy.deepcopy(val))
        elif mode == "replaceArr":
            arr = target.get(prop)
            replace_ref = mod.get("replace")
            new_items = mod.get("items")
            if isinstance(arr, list) and replace_ref is not None:
                new_list = []
                for elem in arr:
                    matches = (
                        (isinstance(elem, dict) and elem.get("name") == replace_ref)
                        or elem == replace_ref
                    )
                    if matches:
                        if isinstance(new_items, list):
                            new_list.extend(copy.deepcopy(new_items))
                        elif new_items is not None:
                            new_list.append(copy.deepcopy(new_items))
                    else:
                        new_list.append(elem)
                target[prop] = new_list
        elif mode == "removeArr":
            arr = target.get(prop)
            names_raw = mod.get("names")
            names = (
                {n for n in names_raw if isinstance(n, str)}
                if isinstance(names_raw, list)
                else ({names_raw} if isinstance(names_raw, str) else set())
            )
            if isinstance(arr, list) and names:
                target[prop] = [
                    elem
                    for elem in arr
                    if not (
                        (isinstance(elem, dict) and elem.get("name") in names)
                        or (isinstance(elem, str) and elem in names)
                    )
                ]


def apply_copy_mods(target: dict, mods: dict | None) -> dict:
    if not isinstance(mods, dict):
        return target
    for prop, instruction in mods.items():
        _apply_single_mod(target, prop, instruction)
    return target


def resolve_copies(entries: list[dict]) -> list[dict]:
    """Resolve 5etools `_copy` and `_mod` inheritance chains recursively."""
    by_key: dict[tuple[str, str], dict] = {}
    for entry in entries:
        name = entry.get("name")
        source = entry.get("source")
        if name and source:
            by_key[(name, source)] = entry

    resolved_cache: dict[tuple[str, str], dict] = {}

    def resolve_one(item: dict, seen: set[tuple[str, str]]) -> dict:
        key = (item.get("name", ""), item.get("source", ""))
        if key in resolved_cache:
            return copy.deepcopy(resolved_cache[key])

        copy_ref = item.get("_copy")
        if not isinstance(copy_ref, dict):
            result = copy.deepcopy(item)
            if key[0] and key[1]:
                resolved_cache[key] = result
            return copy.deepcopy(result)

        parent_key = (copy_ref.get("name", ""), copy_ref.get("source", ""))
        if parent_key in seen or parent_key not in by_key:
            result = copy.deepcopy(item)
            result.pop("_copy", None)
            return result

        parent = resolve_one(by_key[parent_key], seen | {parent_key})
        merged = copy.deepcopy(parent)
        for k, v in item.items():
            if k not in ("_copy",):
                merged[k] = copy.deepcopy(v)

        merged.pop("_copy", None)
        mods = copy_ref.get("_mod")
        if mods:
            apply_copy_mods(merged, mods)

        if key[0] and key[1]:
            resolved_cache[key] = merged
        return copy.deepcopy(merged)

    return [resolve_one(e, set()) for e in entries]
