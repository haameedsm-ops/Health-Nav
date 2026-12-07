def normalize_public_option_name(value):
    return " ".join((value or "").split())


def canonical_public_options(values):
    grouped = {}
    for value in values:
        normalized = normalize_public_option_name(value)
        if not normalized:
            continue
        variants = grouped.setdefault(normalized.casefold(), {})
        variants[normalized] = variants.get(normalized, 0) + 1

    canonical = [
        min(
            variants,
            key=lambda name: (
                -variants[name],
                name.casefold(),
                name.isupper(),
                name != name.title(),
                name,
            ),
        )
        for variants in grouped.values()
    ]
    return sorted(canonical, key=lambda name: (name.casefold(), name))
