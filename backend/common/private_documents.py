import warnings
from pathlib import PurePath

from PIL import Image, UnidentifiedImageError
from pypdf import PdfReader
from pypdf.errors import PdfReadError
from rest_framework import serializers
from django.utils.text import get_valid_filename


DOCUMENT_SIGNATURES = {
    ".pdf": (b"%PDF-",),
    ".png": (b"\x89PNG\r\n\x1a\n",),
    ".jpg": (b"\xff\xd8\xff",),
    ".jpeg": (b"\xff\xd8\xff",),
}
VERIFICATION_DOCUMENT_CONTENT_TYPES = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
}


def validate_private_verification_document(value, max_size):
    filename = value.name or ""
    if (
        not filename
        or "/" in filename
        or "\\" in filename
        or len(filename) > 255
        or any(ord(character) < 32 for character in filename)
    ):
        raise serializers.ValidationError(
            "Use a file name without folder paths (maximum 255 characters)."
        )
    suffix = PurePath(get_valid_filename(filename)).suffix.lower()
    signatures = DOCUMENT_SIGNATURES.get(suffix)
    if signatures is None:
        raise serializers.ValidationError("Upload a PDF, PNG, or JPEG document.")
    if not 0 < value.size <= max_size:
        raise serializers.ValidationError(
            f"The document must be between 1 byte and {max_size // (1024 * 1024)} MB."
        )

    position = value.tell()
    header = value.read(16)
    value.seek(position)
    if not any(header.startswith(signature) for signature in signatures):
        raise serializers.ValidationError(
            "The file content does not match its PDF, PNG, or JPEG extension."
        )

    try:
        if suffix == ".pdf":
            document = PdfReader(value, strict=True)
            if document.is_encrypted or not document.pages:
                raise serializers.ValidationError(
                    "Upload a readable, unencrypted PDF document."
                )
        else:
            with warnings.catch_warnings():
                warnings.simplefilter("error", Image.DecompressionBombWarning)
                with Image.open(value) as image:
                    if image.format not in {"PNG", "JPEG"} or image.width * image.height > 20_000_000:
                        raise serializers.ValidationError(
                            "Upload a valid PNG or JPEG under 20 megapixels."
                        )
                    image.verify()
    except serializers.ValidationError:
        raise
    except (
        Image.DecompressionBombError,
        Image.DecompressionBombWarning,
        UnidentifiedImageError,
        OSError,
        PdfReadError,
        ValueError,
    ) as exc:
        raise serializers.ValidationError(
            "The uploaded file is not a valid PDF, PNG, or JPEG document."
        ) from exc
    finally:
        value.seek(position)
    return value, VERIFICATION_DOCUMENT_CONTENT_TYPES[suffix]
