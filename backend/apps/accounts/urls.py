from django.urls import path

from .views import (
    LoginView,
    AccountActivationConfirmView,
    LogoutView,
    MeView,
    PasswordResetConfirmView,
    PasswordResetRequestView,
    PatientRegistrationView,
    RefreshView,
)

urlpatterns = [
    path("register/patient/", PatientRegistrationView.as_view(), name="patient-register"),
    path("token/", LoginView.as_view(), name="token"),
    path("token/refresh/", RefreshView.as_view(), name="token-refresh"),
    path("logout/", LogoutView.as_view(), name="logout"),
    path("me/", MeView.as_view(), name="me"),
    path("password-reset/request/", PasswordResetRequestView.as_view(), name="password-reset-request"),
    path("password-reset/confirm/", PasswordResetConfirmView.as_view(), name="password-reset-confirm"),
    path("activate/confirm/", AccountActivationConfirmView.as_view(), name="account-activation-confirm"),
]
