# Hospital Admin API capability audit

Base prefix: `/api/v1`

The existing Django REST APIs already cover the Hospital Admin management requirements. This milestone reuses those APIs; it adds no model, migration, or backend endpoint.

| Hospital Admin module | Existing endpoint | Supported operations | Scope / visibility |
|---|---|---|---|
| Hospital profile | `GET /hospitals/{hospital_id}/profile/` | GET | An active hospital administrator membership is required; pending and approved hospitals can be read. |
| Hospital profile | `PATCH /hospitals/{hospital_id}/profile/` | PATCH | An active membership is required; pending and approved hospitals can be edited. The serializer rejects status, review, unknown, and protected fields. |
| Departments | `/hospitals/{hospital_id}/departments/` and `/{department_id}/` | Collection GET/POST; item GET/PATCH/DELETE | Approved hospital plus active membership, or Platform Admin. DELETE soft-deactivates. |
| Facilities | `/hospitals/{hospital_id}/facilities/` and `/{facility_id}/` | Collection GET/POST; item GET/PATCH/DELETE | Approved hospital plus active membership, or Platform Admin. Availability and charges are fields on the canonical facility record. DELETE soft-deactivates. |
| Hospital services | `/hospitals/{hospital_id}/services/` and `/{service_id}/` | Collection GET/POST; item GET/PATCH/DELETE | Approved hospital plus active membership, or Platform Admin. Uses `HospitalService`; `price`, `currency`, `is_available`, and `is_active` are on this record. DELETE soft-deactivates. |
| Service pricing comparison | `/public/compare/services/` and `/public/hospitals/{hospital_id}/services/` | Public GET | Existing public views only include approved hospitals and active, available service records; comparison additionally requires a non-null price. |
| Diagnostics | `/hospitals/{hospital_id}/diagnostics/` and `/{diagnostic_id}/` | Collection GET/POST; item GET/PATCH/DELETE | Approved hospital plus active membership, or Platform Admin. Price, currency, turnaround, and availability are on the existing diagnostic record. DELETE soft-deactivates. |
| Diagnostic price comparison | `/public/compare/diagnostics/` and `/public/hospitals/{hospital_id}/diagnostics/` | Public GET | Existing public views only include approved hospitals and active, available tests; comparison additionally requires a non-null price. |
| Affiliated doctors | `/hospitals/{hospital_id}/doctors/` | GET only | Returns active verified doctors with an active, approved affiliation at the selected approved hospital. No doctor profile CRUD is exposed here. |
| Doctor affiliation requests | `/hospitals/{hospital_id}/doctor-requests/`, `/{request_id}/`, `/{request_id}/approve/`, and `/{request_id}/reject/` | GET list/detail; POST approve/reject | Approved hospital manager or Platform Admin. Decisions are limited to pending requests; doctor request submission/cancellation remains in the doctor-owned `/doctors/affiliations/` workflow. |
| Hospital dashboard statistics | No dashboard endpoint | Derived from the existing department, facility, service, diagnostic, doctor, and pending-request list endpoints | Counts are real API records; failed metrics are shown unavailable. |
| Recent activity | No hospital activity endpoint | Not available | The dashboard reports that an activity feed is unavailable rather than fabricating events. |

`IsHospitalManager` scopes directory CRUD querysets to the URL hospital and requires an approved hospital. `CanManageHospitalProfile` checks the active membership against the requested hospital and limits writes to pending or approved hospitals. The shared doctor request and affiliated-doctor views use `IsHospitalManager`; their querysets are likewise scoped by the hospital ID. Resource serializers validate hospital-local uniqueness, related department ownership, and field values.

The public hospital service and diagnostic detail/comparison serializers expose only the existing public fields. The frontend does not add a parallel service/pricing store.
