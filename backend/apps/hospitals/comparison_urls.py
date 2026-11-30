from django.urls import path

from .directory_views import DiagnosticPriceComparisonView, ServicePriceComparisonView

urlpatterns = [
    path("services/", ServicePriceComparisonView.as_view(), name="compare-services"),
    path("diagnostics/", DiagnosticPriceComparisonView.as_view(), name="compare-diagnostics"),
]

