from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.utils.deconstruct import deconstructible


@deconstructible
class PrivateVerificationStorage(FileSystemStorage):
    def __init__(self):
        super().__init__(
            location=settings.PRIVATE_VERIFICATION_STORAGE_ROOT,
            base_url=None,
            file_permissions_mode=0o600,
            directory_permissions_mode=0o700,
        )

    def url(self, name):
        raise ValueError("Verification documents do not have public URLs.")
