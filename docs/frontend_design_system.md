# HealthNav - Frontend Design System & UI Specification

## 1. Design Principles

HealthNav combines a **public healthcare discovery platform** with a **multi-role hospital & platform administration suite**. The interface must feel trustworthy, calm, clinical, and effortless to navigate.

- **Clarity Over Decoration**: Prioritize scannable information (hospital names, addresses, consultation fees, departments) over visual clutter. Avoid gradients, glassmorphism, and decorative animations.
- **Restrained Surface Hierarchy**: Use crisp white surfaces (`#FFFFFF`) on subtle cool-neutral backgrounds (`#F8FAFC`) separated by hairline borders (`#E2E8F0`). Reserve cards for discrete, actionable units (e.g., a hospital search result or a KPI summary)—do not wrap every text block in a card.
- **Purposeful Color**: Deep Teal (`#0F766E`) anchors primary actions and brand identity; Navy (`#1E293B`) supports navigation, headings, and administrative structure. Semantic colors (success, warning, error, info) appear only for status badges, alerts, and validation.
- **Consistent Geometry**: Stick to a tight border-radius scale (`6px` for inputs/buttons, `8px` for cards/modals, `9999px` for status pills) and restrained elevation.
- **Predictable Workflows**: Every portal uses consistent page headers, table patterns, form layouts, and explicit loading, empty, and error states.

---

## 2. Design Tokens

All tokens are defined as CSS custom properties in `src/styles/variables.css`.

### 2.1 Color Palette

#### Brand & Supporting Colors
| Token | Hex Value | Usage |
| :--- | :--- | :--- |
| `--color-primary` | `#0F766E` | Primary buttons, active nav links, brand accents, map pins |
| `--color-primary-hover` | `#0D645D` | Hover state for primary buttons and links |
| `--color-primary-light` | `#CCFBF1` | Subtle active background tint, selected filter chips |
| `--color-primary-subtle` | `#F0FDFA` | Highlighted table row or callout background |
| `--color-navy` | `#1E293B` | Supporting dark navy for admin sidebar, primary headings |
| `--color-navy-hover` | `#334155` | Sidebar item hover, secondary dark surfaces |

#### Backgrounds & Surfaces
| Token | Hex Value | Usage |
| :--- | :--- | :--- |
| `--bg-page` | `#F8FAFC` | Main application canvas background |
| `--bg-surface` | `#FFFFFF` | Cards, tables, modals, topbar, input fields |
| `--bg-surface-muted` | `#F1F5F9` | Table headers, disabled inputs, skeleton placeholders |
| `--bg-overlay` | `rgba(15, 23, 42, 0.50)` | Modal backdrop overlay |

#### Text Colors
| Token | Hex Value | Usage |
| :--- | :--- | :--- |
| `--text-primary` | `#0F172A` | Primary headings, body copy, table values |
| `--text-secondary` | `#475569` | Subtitles, metadata, table headers, secondary labels |
| `--text-muted` | `#64748B` | Placeholders, helper text, timestamps |
| `--text-inverse` | `#FFFFFF` | Text on primary teal buttons and navy sidebar |

#### Borders
| Token | Hex Value | Usage |
| :--- | :--- | :--- |
| `--border-default` | `#E2E8F0` | Card borders, table dividers, layout borders |
| `--border-strong` | `#CBD5E1` | Form input borders, secondary button borders |
| `--border-focus` | `#0F766E` | Focus ring border on interactive controls |

#### Semantic Colors
| State | Text / Icon | Background | Border | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Success** | `#15803D` | `#DCFCE7` | `#BBF7D0` | `approved`, `available`, `active`, success toasts |
| **Warning** | `#B45309` | `#FEF3C7` | `#FDE68A` | `pending`, `maintenance`, caution banners |
| **Error** | `#B91C1C` | `#FEE2E2` | `#FECACA` | `rejected`, `unavailable`, destructive actions, field errors |
| **Info** | `#0369A1` | `#E0F2FE` | `#BAE6FD` | Informational notices, neutral status tags |

### 2.2 Typography

- **Font Family**: `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`
- **Monospace (IDs / License Numbers)**: `'JetBrains Mono', ui-monospace, SFMono-Regular, monospace`

| Token | Size | Line Height | Weight | Usage |
| :--- | :--- | :--- | :--- | :--- |
| `--text-xs` | `12px` (`0.75rem`) | `16px` | `500` | Badges, helper text, table captions |
| `--text-sm` | `14px` (`0.875rem`) | `20px` | `400 / 500` | Form labels, table cells, secondary nav, buttons |
| `--text-base` | `16px` (`1rem`) | `24px` | `400 / 500` | Body text, descriptions, standard inputs |
| `--text-lg` | `18px` (`1.125rem`) | `26px` | `600` | Card titles, section subheadings |
| `--text-xl` | `20px` (`1.25rem`) | `28px` | `600` | Modal titles, panel headers |
| `--text-2xl` | `24px` (`1.5rem`) | `32px` | `700` | Dashboard & portal page titles |
| `--text-3xl` | `32px` (`2rem`) | `40px` | `700` | Public hero headline (kept restrained, not oversized) |

- **Font Weights**: Regular (`400`), Medium (`500`), Semibold (`600`), Bold (`700`).

### 2.3 Spacing Scale (4px Base)
`4px` (`--space-1`), `8px` (`--space-2`), `12px` (`--space-3`), `16px` (`--space-4`), `20px` (`--space-5`), `24px` (`--space-6`), `32px` (`--space-8`), `40px` (`--space-10`), `48px` (`--space-12`), `64px` (`--space-16`).

### 2.4 Border Radii
| Token | Value | Usage |
| :--- | :--- | :--- |
| `--radius-sm` | `4px` | Checkboxes, small tags |
| `--radius-md` | `6px` | Buttons, inputs, select dropdowns, nav items |
| `--radius-lg` | `8px` | Cards, tables, modals, alert banners |
| `--radius-full` | `9999px` | Status pills/badges, avatars |

### 2.5 Shadows
| Token | Value | Usage |
| :--- | :--- | :--- |
| `--shadow-none` | `none` | Default flat tables and inline sections |
| `--shadow-sm` | `0 1px 2px rgba(15, 23, 42, 0.05)` | Subtle card elevation |
| `--shadow-md` | `0 4px 12px rgba(15, 23, 42, 0.08)` | Dropdown menus, popovers, sticky search bar |
| `--shadow-lg` | `0 12px 24px rgba(15, 23, 42, 0.12)` | Modal dialogs, toast notifications |

### 2.6 Control Sizes
- **Buttons**:
  - `sm`: height `32px`, padding `0 12px`, font `13px` (table row actions)
  - `md` (default): height `40px`, padding `0 16px`, font `14px` (standard forms & actions)
  - `lg`: height `48px`, padding `0 24px`, font `15px` (hero search CTA, auth submit)
- **Inputs & Selects**:
  - `md` (default): height `40px`, padding `0 12px`, font `14px`, border `1px solid #CBD5E1`
  - `lg` (hero search): height `48px`, padding `0 16px`, font `15px`

### 2.7 Responsive Breakpoints
- `--bp-sm`: `640px` (Mobile landscape)
- `--bp-md`: `768px` (Tablet portrait)
- `--bp-lg`: `1024px` (Laptop / small desktop)
- `--bp-xl`: `1280px` (Desktop)

---

## 3. Shared UI Component Design

| Component | Visual & Behavioral Specification |
| :--- | :--- |
| **Buttons** | Variants: `primary` (solid `#0F766E`, white text), `secondary` (white bg, `#CBD5E1` border, `#0F172A` text), `ghost` (transparent, hover `#F1F5F9`), `danger` (solid `#B91C1C` or outline `#B91C1C` for destructive confirmation). Support `isLoading` (inline spinner + disabled) and leading Lucide icon. |
| **Inputs** | White background, `1px solid #CBD5E1`, `6px` radius. Top label (`14px`, weight `500`), optional helper text below, and inline error state (`#B91C1C` border + error message). |
| **Search Bars** | Input with leading `Search` Lucide icon (`18px`, `#64748B`), clear (`X`) button when non-empty, and debounced `onChange` or explicit submit button. |
| **Select Dropdowns** | Native styled `<select>` (or accessible custom select) matching `40px` input height with trailing `ChevronDown` icon. |
| **Textareas** | Vertical resize enabled, `min-height: 96px`, `12px` padding, matching input border and focus ring. |
| **Checkbox & Radio** | `16px x 16px` control with `#0F766E` checked fill, `4px` radius for checkbox, full circle for radio, paired with clickable `14px` label (`gap: 8px`). |
| **Cards** | White `#FFFFFF`, `1px solid #E2E8F0`, `8px` radius, `16px`–`24px` padding, `--shadow-sm`. Used selectively for hospital listings, KPI summaries, and detail panels. |
| **Tables** | Clean full-width data tables inside a bordered `8px` container. `#F1F5F9` header row (`12px` uppercase `#475569` text), `48px`–`56px` row height, `1px solid #E2E8F0` row dividers, subtle `#F8FAFC` hover, right-aligned action buttons. |
| **Badges / Status Labels** | Pill-shaped (`9999px` radius), `12px` medium text, `4px 10px` padding. Maps directly to `approved`/`available` (Success), `pending`/`maintenance` (Warning), `rejected`/`unavailable` (Error), and roles (Info/Navy). |
| **Modal Dialogs** | Centered container (`max-width: 520px` or `680px`), `#FFFFFF` surface, `8px` radius, `--shadow-lg`, backdrop `rgba(15, 23, 42, 0.50)`. Header with title + close `X`, scrollable body, sticky footer with Cancel/Submit. Closes on `Escape`. |
| **Confirmation Dialogs** | Compact modal (`max-width: 420px`) for irreversible or sensitive actions (e.g., Delete Doctor, Reject Hospital). Reject actions include a **required `rejection_reason` textarea** with validation. |
| **Toast Notifications** | Fixed top-right stack (`max-width: 360px`), left semantic accent bar (`4px`), icon, concise message, auto-dismiss after `4s` with manual close button. |
| **Pagination** | Centered or right-aligned bar showing `"Showing X–Y of Z results"` alongside Previous/Next and numbered page buttons (`36px` square, active `#0F766E`). |
| **Tabs** | Horizontal underline tabs (`border-bottom: 2px solid #E2E8F0`, active tab `#0F766E` border and text). Used on Hospital Detail page. |
| **Breadcrumbs** | `13px` `#64748B` links separated by `ChevronRight` (`14px`), current page in `#0F172A` medium weight. |
| **Loading Skeletons** | `#F1F5F9` rounded blocks with subtle pulse opacity (`0.6`–`1.0`) matching card/table row dimensions. |
| **Empty States** | Centered container with muted Lucide icon (`40px`), clear heading, 1-line explanation, and optional primary action (e.g., "Reset filters" or "Add your first department"). |
| **Error States** | Soft `#FEE2E2` banner with `AlertCircle` icon, human-readable error message, and "Try again" button. |
| **Tooltips & Dropdown Menus** | Dark navy `#1E293B` tooltip (`12px` white text, `4px` radius). Dropdown menus: `#FFFFFF` surface, `1px solid #E2E8F0`, `--shadow-md`, `6px` radius, `36px` item height. |

---

## 4. Public Portal Design

1. **Landing / Home Page (`/`)**:
   - **Hero Section**: Clean white/light-teal tinted (`#F0FDFA`) split or centered container (no heavy full-bleed stock clutter). Concise headline (*"Find Verified Hospitals, Doctors & Transparent Fees"*), subtitle, and a prominent unified **Search Bar** (`Hospital name or city` + `Department` select + `Search Hospitals` button).
   - **Quick Discovery**: Popular Departments grid (6–8 clean clickable chips/links like Cardiology, Orthopedics, Pediatrics, Neurology) that route to `/search?department=...`.
   - **Featured Verified Hospitals**: 3-column grid of approved hospitals showing primary image, name, city, top departments, and starting consultation fee.
   - **How It Works / Role Callout**: Brief 3-step explanation for Patients, plus a clean link for Hospital Administrators to register their institution.
2. **Hospital Search & Results (`/search`)**:
   - **Top Filter Bar / Left Sidebar**: Search input (name/city), Department dropdown, Facility dropdown, Max Consultation Fee input/select, Sort dropdown (Name, Lowest Fee, Distance), and a **List / Map** view toggle. Filters remain compact and collapsible on smaller screens.
   - **Results Area**: Clean hospital listing cards (thumbnail, verified badge, name, city/address, department tags, starting fee, "View Details" link) paired with an interactive **Leaflet + OpenStreetMap** panel showing clickable hospital pins.
3. **Hospital Details Page (`/hospitals/:id`)**:
   - **Header**: Breadcrumb, hospital name, verified badge, address, contact phone/email, and image gallery (primary image + thumbnails).
   - **Tabbed Content**: `Overview` (description + Leaflet location map), `Doctors` (list with specialty & experience), `Departments`, `Facilities`, `Services`, `Diagnostics & Scans` (with pricing), and `Consultation Fees` (clear table comparing doctor-specific and department-level fees).
4. **Doctor Directory (`/doctors`) & Doctor Details (`/doctors/:id`)**:
   - Searchable/filterable directory by name, specialty, city, or hospital. Doctor detail page shows qualifications, experience, primary department, hospital link, consultation info, and associated fees.
5. **Department Listings (`/departments`) & Facilities/Services (`/facilities`)**:
   - Clean directory pages grouping available departments and facility categories across verified hospitals, linking directly to filtered search results.
6. **Fee Comparison**:
   - Integrated into search results ("From ₹X") and a dedicated **Consultation Fees** tab/table on Hospital Details comparing doctor fees vs. department standard fees side-by-side.
7. **Login (`/login`), Register (`/register`), & Doctor Join Request (`/doctor-join-request`)**:
   - Centered `AuthLayout` card (`max-width: 440px`) with clean form fields, inline validation, and role-appropriate registration flow (Patient vs. Hospital Admin). Doctor Join Request uses a structured multi-section form (Personal Info, Credentials & License, Target Hospital & Department).

---

## 5. Hospital Administrator Portal

Accessible only to `hospital_admin` users, scoped strictly to their assigned `hospital_id`.

- **Navigation & Topbar**: Fixed left navy sidebar (`240px`) with hospital name/verification status badge and links: `Dashboard`, `Hospital Profile`, `Images`, `Departments`, `Doctors`, `Join Requests`, `Facilities`, `Services`, `Consultation Fees`, `Diagnostic Tests`, `Scan Services`, `Account Settings`. Topbar displays current page title, user profile dropdown, and "View Public Profile" link.
- **Dashboard (`/hospital-admin/dashboard`)**: Verification status banner (if `pending` or `rejected` with `rejection_reason`), 4 KPI summary cards (Active Doctors, Departments, Pending Join Requests, Total Services/Tests), and a Quick Actions / Recent Join Requests table.
- **Hospital Profile (`/hospital-admin/profile`)**: Structured 2-column form (Basic Info, Address & Coordinates with interactive Leaflet pin picker). Verification fields (`verification_status`, `verified_by`, `verified_at`, `rejection_reason`) are displayed as **read-only** status indicators.
- **Hospital Images (`/hospital-admin/images`)**: Upload dropzone/input, gallery grid with `Primary` badge, "Set as Primary" action, caption edit, and delete confirmation.
- **CRUD Pages** (`Departments`, `Doctors`, `Facilities`, `Services`, `Consultation Fees`, `Diagnostic Tests`, `Scan Services`):
  - Consistent **Page Header** (title + subtitle + `+ Add <Entity>` primary button).
  - **Filter/Search Bar** above a clean **Data Table** with status badges and Edit/Delete row actions.
  - **Add/Edit Modal or Drawer** with clear validation (e.g., `ConsultationFee` radio toggle enforcing **Doctor OR Department** selection; `Doctor` department dropdown filtered to the admin's hospital).
- **Doctor Registration Requests (`/hospital-admin/doctors` or dedicated tab)**:
  - Filterable by `pending`, `approved`, `rejected`.
  - Row detail modal showing structured applicant credentials (`license_number`, `qualification`, `experience_years`, `email`, `phone`).
  - **Approve** button (confirmation dialog explaining a `Doctor` record will be created atomically) and **Reject** button (confirmation dialog requiring `rejection_reason`).

---

## 6. Platform Administrator Portal

The current frontend demo uses a separate Platform Admin shell and fictional browser-persisted hospital records; it does not perform real verification or authenticate roles.

- **Navigation**: Responsive navy sidebar with `Dashboard`, `Hospitals`, and `Hospital Approvals`, plus topbar search, pending-approval notifications, and an admin profile menu.
- **Platform Dashboard (`/platform/dashboard`)**: Data-derived hospital status totals, doctor count, recent hospital activity, pending approvals, recently registered hospitals, and status-based quick links.
- **Hospital Directory (`/platform/hospitals`)**: Search by name, registration ID, email, or location; filter by status and hospital type; sort by registration date, status, or name; view full registration details; manage approval, rejection, suspension, and reinstatement states.
- **Hospital Approvals (`/platform/hospital-approvals`)**: Search and filter applications, inspect hospital/contact/administrator/registration/capability details, approve with confirmation, reject with a required reason, and reopen rejected applications for review.
- **Legacy paths**: `/admin/dashboard` and `/admin/hospitals` redirect to their `/platform/*` equivalents. `/admin/users` remains a placeholder route.
- **Demo persistence**: Hospital statuses and review history are stored separately from public and Hospital Admin demo records in browser local storage.

---

## 7. Layout System

| Layout | Structure & Behavior |
| :--- | :--- |
| **`PublicLayout`** | Sticky top navbar (`64px` height, `#FFFFFF`, `1px solid #E2E8F0` bottom border) with HealthNav logo, primary links (`Hospitals`, `Doctors`, `Departments`, `Facilities`), and `Login` / `Register` (or Dashboard link if logged in). Centered content container (`max-width: 1200px`, `padding: 0 24px`). Clean minimal footer. |
| **`AuthLayout`** | Full-viewport `#F8FAFC` background, centered brand logo at top, single white card (`max-width: 440px`, `32px` padding, `8px` radius), and back-to-home link. |
| **`HospitalAdminLayout`** | Fixed left sidebar (`240px`, `#1E293B` navy) + fluid main area (`margin-left: 240px`). Sticky topbar (`64px`, `#FFFFFF`, `1px solid #E2E8F0`). Content container (`max-width: 1280px`, `padding: 24px 32px`). |
| **`PlatformAdminLayout`** | Same structural shell as `HospitalAdminLayout` (`240px` `#1E293B` sidebar, `64px` `#FFFFFF` topbar) with a distinct `"Platform Admin"` badge in the sidebar header to prevent role confusion. |

---

## 8. Responsive Design

- **Desktop (`>= 1280px`)**: Full multi-column grids (3-column hospital cards, split list + Leaflet map on `/search`, persistent `240px` admin sidebar).
- **Laptop (`1024px – 1279px`)**: 2–3 column grids, `220px`–`240px` sidebar, full data tables.
- **Tablet (`768px – 1023px`)**:
  - Public search stacks filters in a collapsible top bar; List/Map switches to tabbed toggle instead of side-by-side split.
  - Admin sidebar collapses into a slide-over drawer triggered by a topbar hamburger button.
  - Forms switch from 2-column to 1-column where needed.
- **Mobile (`< 768px`)**:
  - Public navbar collapses into a clean mobile drawer.
  - Hero search inputs stack vertically (`100%` width, `48px` height).
  - Tables wrap in `overflow-x: auto` horizontal scroll containers (or compact stacked key-value cards for key lists).
  - Modals expand to `width: calc(100% - 32px)` with sticky action footers.

---

## 9. Accessibility and Usability

- **Keyboard Navigation**: Logical `Tab` order, `Escape` closes modals/dropdowns, `Enter`/`Space` activates custom controls.
- **Visible Focus States**: All interactive elements use `outline: 2px solid #0F766E; outline-offset: 2px;` on `:focus-visible`.
- **Accessible Labels**: Every `<input>`, `<select>`, and `<textarea>` has an explicit `<label htmlFor="...">`; icon-only buttons include `aria-label`.
- **Color Contrast**: `#0F172A` on `#FFFFFF` (>15:1) and `#FFFFFF` on `#0F766E` (>5.2:1) meet WCAG AA contrast standards.
- **Validation & Error Feedback**: Required fields marked clearly; inline error messages linked via `aria-describedby`; server validation errors mapped directly to form fields.
- **Touch-Friendly Controls**: Minimum `40px` height on standard buttons/inputs (`44px+` tap targets on mobile).
- **Loading & Empty States**: Screen-reader-friendly `aria-busy` / `role="status"` on loading skeletons and toast notifications.

---

## 10. Page-by-Page Wireframe Descriptions

- **Home (`/`)**: Top Navbar -> Hero Banner (left-aligned or centered search bar + quick department chips) -> 3-col Featured Hospitals -> 3-col Platform Overview (Patients / Hospitals / Verified Data) -> Footer.
- **Hospital Search (`/search`)**: Top Navbar -> Compact Filter Bar (Search, City, Department, Facility, Max Fee, Sort, List/Map toggle) -> Split View: Left scrollable Hospital Cards + Pagination | Right sticky Leaflet Map.
- **Hospital Detail (`/hospitals/:id`)**: Breadcrumb -> Hospital Header Card (Gallery left, Title/Verified Badge/Address/Contact right) -> Horizontal Tabs (`Overview`, `Doctors`, `Departments`, `Facilities`, `Services`, `Diagnostics & Scans`, `Consultation Fees`) -> Tab Panel Content.
- **Doctor Directory (`/doctors`)**: Page Header -> Search & Specialty/City Filter Bar -> 3-col Doctor Cards (Name, Specialty, Qualification, Experience, Hospital, Fee preview) -> Pagination.
- **Hospital Admin Dashboard (`/hospital-admin/dashboard`)**: Topbar -> Verification Status Alert (if not approved) -> 4-col KPI Row -> 2-col Section: Recent Doctor Join Requests Table (left) + Quick Profile Checklist (right).
- **Hospital Admin CRUD Pages**: Page Header (`Title` + `+ Add` button) -> Search/Filter Row -> Bordered Data Table -> Modal Form on Add/Edit -> Confirmation Dialog on Delete.
- **Platform Admin (`/platform/dashboard`, `/platform/hospitals`, `/platform/hospital-approvals`)**: Data-driven status dashboard -> searchable/filterable hospital directory -> application details and confirmed approve/reject actions (rejection reason required); use responsive hospital cards on small screens.

---

## 11. Component Reuse Strategy

- **Shared Across All Portals (`src/components/`)**: `Button`, `Input`, `Select`, `Textarea`, `Checkbox`, `RadioGroup`, `Card`, `Table`, `Badge`, `Modal`, `ConfirmDialog`, `Toast`, `Pagination`, `Tabs`, `Breadcrumbs`, `Skeleton`, `EmptyState`, `ErrorBanner`, `MapView` (Leaflet wrapper).
- **Public-Specific (`src/features/hospitals/`, `src/features/doctors/`)**: `HospitalSearchFilters`, `HospitalCard`, `HospitalGallery`, `FeeComparisonTable`, `DoctorCard`, `DoctorJoinRequestForm`.
- **Hospital-Admin-Specific (`src/features/hospitalAdmin/`)**: `VerificationBanner`, `ImageManagerGrid`, `ConsultationFeeModal` (with Doctor/Department XOR toggle), `DoctorRequestReviewModal`.
- **Platform-Admin-Specific (`src/features/platformAdmin/`)**: `HospitalVerificationModal`, `RejectReasonModal`, `UserStatusToggle`.

---

## 12. Implementation Roadmap

1. **Design Tokens & Base Styles**: Create `src/styles/variables.css`, `reset.css`, `global.css`, and `utilities.css`.
2. **Shared UI Components**: Build and visually verify `Button`, `Input`, `Select`, `Badge`, `Card`, `Table`, `Modal`, `ConfirmDialog`, `Toast`, `Pagination`, `Tabs`, `EmptyState`, `ErrorBanner`, and `Skeleton`.
3. **Layouts & Routing Shell**: Implement `PublicLayout`, `AuthLayout`, `HospitalAdminLayout`, `PlatformAdminLayout`, and `ProtectedRoute`.
4. **Authentication Pages**: Build Login, Register (Patient / Hospital Admin), and `AuthContext` integration.
5. **Public Portal**: Implement Home, Hospital Search + Leaflet `MapView`, Hospital Detail tabs, Doctor Directory/Details, Departments, Facilities, and Doctor Join Request.
6. **Hospital Admin Portal**: Implement Dashboard, Profile + Map Pin Picker, Image Manager, all 7 CRUD tables/modals, and Doctor Request Review.
7. **Platform Admin Portal**: Implement Platform Dashboard, Hospital Verification Queue (Approve/Reject), Hospital Management, and User Management.
8. **Responsive & Accessibility Refinement**: Test across `375px`, `768px`, `1024px`, and `1440px` viewports, verify keyboard navigation, focus rings, and error states.
