import re


PHONE_PATTERN = re.compile(r"^\+?[0-9\s().-]+$")


def normalize_unique_text(value):
    return " ".join(str(value or "").strip().split()).lower()


def is_valid_phone_number(value):
    value = str(value or "").strip()
    digit_count = len(re.sub(r"\D", "", value))
    return bool(PHONE_PATTERN.fullmatch(value) and 7 <= digit_count <= 15)