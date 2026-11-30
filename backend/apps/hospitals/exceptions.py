from rest_framework.exceptions import APIException


class ConflictError(APIException):
    status_code = 409
    default_code = "conflict"
    default_detail = "The request conflicts with the current resource state."
