from rest_framework.views import exception_handler


def healthnav_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is None:
        return response

    code = getattr(exc, "default_code", "error")
    details = response.data
    if isinstance(details, dict) and "detail" in details:
        detail = details["detail"]
        if isinstance(detail, (list, tuple)):
            detail = detail[0] if detail else ""
        message = str(detail)
        details = None
    elif isinstance(details, list) and details:
        message = str(details[0])
    else:
        message = "Review the submitted fields."

    response.data = {
        "success": False,
        "error": {
            "code": code,
            "message": message,
            "details": details,
        },
    }
    return response