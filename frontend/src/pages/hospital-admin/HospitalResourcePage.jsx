import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import PageHeader from '../../components/ui/PageHeader';
import { HealthNavInlineLoader } from '../../components/common/HealthNavLoading';
import {
  ManagementDialog,
  ManagementNotice,
} from '../../components/hospital-admin/ManagementPrimitives';
import useHospitalAdmin from '../../context/useHospitalAdmin';
import { getApiErrorMessage, getApiFieldErrors } from '../../services/apiErrors';
import {
  createHospitalResource,
  deactivateHospitalResource,
  listAllHospitalResources,
  updateHospitalResource,
} from '../../services/hospitalAdminService';
import { listHospitalDoctorRequests } from '../../services/hospitalService';
import './hospital-management.css';

const choices = {
  facilityCategories: [
    ['emergency', 'Emergency'],
    ['critical_care', 'Critical care'],
    ['transport', 'Transport'],
    ['pharmacy', 'Pharmacy'],
    ['support', 'Support'],
    ['imaging', 'Imaging'],
    ['accommodation', 'Accommodation'],
    ['accessibility', 'Accessibility'],
    ['other', 'Other'],
  ],
  facilityAvailability: [
    ['available', 'Available'],
    ['unavailable', 'Unavailable'],
    ['maintenance', 'Maintenance'],
  ],
  serviceCategories: [
    ['consultation', 'Consultation'],
    ['emergency', 'Emergency'],
    ['surgery', 'Surgery'],
    ['therapy', 'Therapy'],
    ['other', 'Other'],
  ],
  diagnosticCategories: [
    ['blood', 'Blood tests'],
    ['urine', 'Urine tests'],
    ['imaging', 'Imaging'],
    ['cardiology', 'Cardiology'],
    ['pathology', 'Pathology'],
    ['microbiology', 'Microbiology'],
    ['other', 'Other'],
  ],
};

const configurations = {
  departments: {
    title: 'Departments',
    description: 'Manage the departments listed for your hospital.',
    singular: 'department',
    fields: [
      { name: 'name', label: 'Department name', required: true, maxLength: 150 },
      { name: 'description', label: 'Description', type: 'textarea' },
    ],
  },
  facilities: {
    title: 'Facilities',
    description: 'Manage hospital facilities and their current availability.',
    singular: 'facility',
    fields: [
      { name: 'name', label: 'Facility name', required: true, maxLength: 150 },
      { name: 'category', label: 'Category', type: 'select', required: true, options: choices.facilityCategories },
      { name: 'description', label: 'Description', type: 'textarea' },
      { name: 'availability', label: 'Availability', type: 'select', required: true, options: choices.facilityAvailability },
      { name: 'opening_time', label: 'Opening time', type: 'time' },
      { name: 'closing_time', label: 'Closing time', type: 'time' },
      { name: 'charges', label: 'Charges', type: 'number', min: 0, max: 99999999.99, step: '0.01' },
    ],
  },
  services: {
    title: 'Consultation & Services',
    description: 'Manage the hospital’s canonical services, prices, and availability.',
    singular: 'service',
    hasDepartments: true,
    fields: [
      { name: 'name', label: 'Service name', required: true, maxLength: 200 },
      { name: 'category', label: 'Category', type: 'select', required: true, options: choices.serviceCategories },
      { name: 'department', label: 'Department', type: 'department' },
      { name: 'description', label: 'Description', type: 'textarea' },
      { name: 'price', label: 'Price (optional)', type: 'number', min: 0, max: 99999999.99, step: '0.01' },
      { name: 'currency', label: 'Currency', defaultValue: 'INR', required: true, maxLength: 3 },
      { name: 'is_available', label: 'Available to patients', type: 'checkbox' },
    ],
  },
  diagnostics: {
    title: 'Diagnostics',
    description: 'Manage diagnostic tests, prices, and availability.',
    singular: 'diagnostic test',
    hasDepartments: true,
    fields: [
      { name: 'name', label: 'Test name', required: true, maxLength: 200 },
      { name: 'code', label: 'Test code (optional)', maxLength: 80 },
      { name: 'category', label: 'Category', type: 'select', required: true, options: choices.diagnosticCategories },
      { name: 'department', label: 'Department', type: 'department' },
      { name: 'description', label: 'Description', type: 'textarea' },
      { name: 'price', label: 'Price', type: 'number', required: true, min: 0, max: 99999999.99, step: '0.01' },
      { name: 'currency', label: 'Currency', defaultValue: 'INR', required: true, maxLength: 3 },
      { name: 'turnaround_time_minutes', label: 'Turnaround time (minutes, optional)', type: 'number', min: 1, step: 1 },
      { name: 'is_available', label: 'Available to patients', type: 'checkbox' },
    ],
  },
};

function toDraft(config, record) {
  return Object.fromEntries(config.fields.map((field) => {
    let value = record?.[field.name] ?? field.defaultValue ?? '';
    if (field.type === 'checkbox') value = record ? Boolean(value) : field.name === 'is_active' || field.name === 'is_available';
    if (field.type === 'department') value = record?.department == null ? '' : String(record.department);
    if (field.type === 'time' && typeof value === 'string') value = value.slice(0, 5);
    if (field.type === 'number' && value !== '') value = String(value);
    return [field.name, value];
  }));
}

function validateDraft(config, draft) {
  const errors = {};
  for (const field of config.fields) {
    const value = draft[field.name];
    if (field.required && String(value ?? '').trim() === '') {
      errors[field.name] = `${field.label.replace(/\s*\(.*\)$/, '')} is required.`;
    }
    if (field.maxLength && String(value ?? '').length > field.maxLength) {
      errors[field.name] = `${field.label} must be ${field.maxLength} characters or fewer.`;
    }
    if (field.type === 'number' && value !== '' && (!Number.isFinite(Number(value)) || Number(value) < (field.min ?? 0))) {
      errors[field.name] = `${field.label} must be ${field.min ?? 0} or greater.`;
    }
    if (field.type === 'number' && value !== '' && field.max != null && Number(value) > field.max) {
      errors[field.name] = `${field.label} must not exceed ${field.max}.`;
    }
    if (field.step === 1 && value !== '' && !Number.isInteger(Number(value))) {
      errors[field.name] = `${field.label} must be a whole number.`;
    }
    if (field.step === '0.01' && value !== '' && !/^\d+(?:\.\d{1,2})?$/.test(String(value))) {
      errors[field.name] = `${field.label} must have no more than two decimal places.`;
    }
  }
  if (draft.opening_time && !draft.closing_time) {
    errors.closing_time = 'Provide both operating hours or leave both blank.';
  }
  if (draft.closing_time && !draft.opening_time) {
    errors.opening_time = 'Provide both operating hours or leave both blank.';
  }
  return errors;
}

function buildPayload(config, draft) {
  return Object.fromEntries(config.fields.map((field) => {
    let value = draft[field.name];
    if (field.type === 'number') value = value === '' ? null : Number(value);
    if (field.type === 'department') value = value === '' ? null : Number(value);
    if (typeof value === 'string') value = value.trim();
    return [field.name, value];
  }));
}

function ResourceForm({ config, draft, onChange, onSubmit, onCancel, errors, saving, departments }) {
  function renderField(field) {
    const value = draft[field.name];
    const error = errors[field.name];
    if (field.type === 'hidden') return null;
    if (field.type === 'checkbox') {
      return (
        <label className="management-form__check" key={field.name}>
          <input
            type="checkbox"
            name={field.name}
            checked={Boolean(value)}
            onChange={onChange}
          />
          <span>{field.label}</span>
        </label>
      );
    }
    if (field.type === 'select' || field.type === 'department') {
      const options = field.type === 'department'
        ? [['', 'Unassigned'], ...departments.filter((department) => department.is_active).map(
          (department) => [String(department.id), department.name],
        )]
        : field.options;
      return (
        <div className="management-form__field" key={field.name}>
          <label className="ui-field__label" htmlFor={`resource-${field.name}`}>
            {field.label}{field.required && <span aria-hidden="true"> *</span>}
          </label>
          <select
            id={`resource-${field.name}`}
            name={field.name}
            className="management-select"
            value={value}
            onChange={onChange}
            aria-invalid={Boolean(error) || undefined}
          >
            <option value="">Select an option</option>
            {options.map(([optionValue, label]) => (
              <option key={`${field.name}-${optionValue}`} value={optionValue}>{label}</option>
            ))}
          </select>
          {error && <span className="ui-field__error" role="alert">{error}</span>}
        </div>
      );
    }
    if (field.type === 'textarea') {
      return (
        <div className="management-form__field management-form__field--wide" key={field.name}>
          <label className="ui-field__label" htmlFor={`resource-${field.name}`}>{field.label}</label>
          <textarea
            id={`resource-${field.name}`}
            name={field.name}
            className="management-form__textarea"
            rows={3}
            value={value}
            onChange={onChange}
            aria-invalid={Boolean(error) || undefined}
          />
          {error && <span className="ui-field__error" role="alert">{error}</span>}
        </div>
      );
    }
    return (
      <div className="management-form__field" key={field.name}>
        <Input
          id={`resource-${field.name}`}
          name={field.name}
          label={<>{field.label}{field.required && <span aria-hidden="true"> *</span>}</>}
          type={field.type || 'text'}
          min={field.min}
          step={field.step}
          maxLength={field.maxLength}
          max={field.max}
          value={value}
          onChange={onChange}
          error={error}
          required={field.required}
        />
      </div>
    );
  }

  return (
    <form className="management-form" onSubmit={onSubmit} noValidate>
      <div className="management-form__grid">
        {config.fields.map(renderField)}
      </div>
      {errors.non_field_errors && <ManagementNotice variant="error">{errors.non_field_errors}</ManagementNotice>}
      <div className="management-form__actions">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>Cancel</Button>
        <Button type="submit" isLoading={saving}>{saving ? 'Saving…' : 'Save changes'}</Button>
      </div>
    </form>
  );
}

export default function HospitalResourcePage({
  resource,
  categoryFilter,
  titleOverride,
  descriptionOverride,
}) {
  const config = useMemo(() => {
    const baseConfig = configurations[resource];
    if (!baseConfig || resource !== 'services' || !categoryFilter) return baseConfig;
    return {
      ...baseConfig,
      title: titleOverride || baseConfig.title,
      description: descriptionOverride || baseConfig.description,
      fields: baseConfig.fields.map((field) => (
        field.name === 'category'
          ? { ...field, type: 'hidden', defaultValue: categoryFilter }
          : field
      )),
    };
  }, [categoryFilter, descriptionOverride, resource, titleOverride]);
  const { hospitalId, hospital } = useHospitalAdmin();
  const [records, setRecords] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState(null);
  const [draft, setDraft] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});

  const loadRecords = useCallback(async (signal) => {
    if (!hospitalId || hospital?.hospital_status !== 'approved') {
      setRecords([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [resourceData, departmentData] = await Promise.all([
        listAllHospitalResources(hospitalId, resource, { signal }),
        config.hasDepartments
          ? listAllHospitalResources(hospitalId, 'departments', { signal })
          : Promise.resolve({ results: [] }),
      ]);
      if (!signal?.aborted) {
        setRecords(resourceData.results);
        setDepartments(departmentData.results);
      }
    } catch (requestError) {
      if (!signal?.aborted) setError(getApiErrorMessage(requestError, `${config.title} could not be loaded.`));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [config.hasDepartments, config.title, hospital?.hospital_status, hospitalId, resource]);

  useEffect(() => {
    const controller = new AbortController();
    loadRecords(controller.signal);
    return () => controller.abort();
  }, [loadRecords]);

  const filteredRecords = useMemo(() => records.filter((record) => (
    (!categoryFilter || record.category === categoryFilter)
    && `${record.name} ${record.description || ''}`.toLowerCase().includes(search.trim().toLowerCase())
  )), [categoryFilter, records, search]);

  function openEditor(record = null) {
    setDraft(toDraft(config, record));
    setFieldErrors({});
    setError('');
    setMessage('');
    setDialog(record ? { mode: 'edit', record } : { mode: 'create' });
  }

  function closeEditor() {
    if (!saving) setDialog(null);
  }

  function updateField(event) {
    const { name, value, checked, type } = event.target;
    setDraft((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
    setFieldErrors((current) => ({ ...current, [name]: '' }));
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const validationErrors = validateDraft(config, draft);
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length) return;

    setSaving(true);
    setError('');
    try {
      const payload = buildPayload(config, draft);
      if (categoryFilter) payload.category = categoryFilter;
      if (dialog.mode === 'edit') {
        await updateHospitalResource(hospitalId, resource, dialog.record.id, payload);
        setMessage(`${config.singular[0].toUpperCase()}${config.singular.slice(1)} updated.`);
      } else {
        await createHospitalResource(hospitalId, resource, payload);
        setMessage(`${config.singular[0].toUpperCase()}${config.singular.slice(1)} added.`);
      }
      setDialog(null);
      await loadRecords();
    } catch (requestError) {
      setFieldErrors(getApiFieldErrors(requestError));
      setError(getApiErrorMessage(requestError, `${config.singular} could not be saved.`));
    } finally {
      setSaving(false);
    }
  }

  async function deactivate(record) {
    if (saving) return;
    setSaving(true);
    setError('');
    let dependencyMessage = '';
    try {
      if (resource === 'departments') {
        const [services, diagnostics, requests] = await Promise.all([
          listAllHospitalResources(hospitalId, 'services'),
          listAllHospitalResources(hospitalId, 'diagnostics'),
          listHospitalDoctorRequests(hospitalId, { page_size: 100 }),
        ]);
        let allRequests = requests.results;
        let next = requests.next;
        let page = 2;
        while (next) {
          const result = await listHospitalDoctorRequests(hospitalId, { page, page_size: 100 });
          allRequests = [...allRequests, ...result.results];
          next = result.next;
          page += 1;
        }
        const servicesUsing = services.results.filter((item) => item.department === record.id).length;
        const diagnosticsUsing = diagnostics.results.filter((item) => item.department === record.id).length;
        const affiliationsUsing = allRequests.filter((item) => item.department_id === record.id).length;
        const total = servicesUsing + diagnosticsUsing + affiliationsUsing;
        if (total) {
          dependencyMessage = ` ${total} service, test, or doctor affiliation reference(s) will remain attached; no associated records will be deleted.`;
        }
      }
      if (!window.confirm(`Deactivate “${record.name}”? It will no longer be publicly listed.${dependencyMessage}`)) return;
      await deactivateHospitalResource(hospitalId, resource, record.id);
      setMessage(`${config.singular[0].toUpperCase()}${config.singular.slice(1)} deactivated.`);
      await loadRecords();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, `${config.singular} could not be deactivated.`));
    } finally {
      setSaving(false);
    }
  }

  async function toggleAvailability(record) {
    if (saving) return;
    const payload = resource === 'facilities'
      ? { availability: record.availability === 'available' ? 'unavailable' : 'available' }
      : { is_available: !record.is_available };
    setSaving(true);
    setError('');
    try {
      await updateHospitalResource(hospitalId, resource, record.id, payload);
      setMessage(`${config.singular[0].toUpperCase()}${config.singular.slice(1)} availability updated.`);
      await loadRecords();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Availability could not be updated.'));
    } finally {
      setSaving(false);
    }
  }

  if (!config) return null;

  return (
    <div className="hospital-management">
      <PageHeader
        title={config.title}
        description={config.description}
        className="hospital-management__header"
        actions={hospital?.hospital_status === 'approved' && (
          <Button onClick={() => openEditor()} disabled={loading || saving}>
            <Plus size={16} aria-hidden="true" /> Add {config.singular}
          </Button>
        )}
      />
      {hospital?.hospital_status !== 'approved' && (
        <ManagementNotice>
          Hospital management is available after the hospital application is approved.
        </ManagementNotice>
      )}
      {error && <ManagementNotice variant="error">{error}</ManagementNotice>}
      {message && <ManagementNotice variant="success">{message}</ManagementNotice>}
      {hospital?.hospital_status === 'approved' && (
        <Card className="hospital-management__directory">
          <div className="hospital-management__directory-heading">
            <div>
              <h2>{config.title} directory</h2>
              <p>{records.length} record{records.length === 1 ? '' : 's'} from the hospital API</p>
            </div>
          </div>
          <div className="hospital-management__filters">
            <Input
              label={`Search ${config.title.toLowerCase()}`}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={`Search ${config.title.toLowerCase()}`}
              icon={Search}
            />
          </div>
          {loading ? (
            <HealthNavInlineLoader label={`Loading ${config.title.toLowerCase()}…`} />
          ) : error && !records.length ? (
            <p role="status">Records could not be displayed because the hospital API request failed.</p>
          ) : filteredRecords.length ? (
            <div className="hospital-management__facility-grid">
              {filteredRecords.map((record) => (
                <article className="management-item-card" key={record.id}>
                  <div className="management-item-card__title-row">
                    <h3>{record.name}</h3>
                    <Badge variant={record.is_active ? 'success' : 'neutral'}>
                      {record.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                  {record.description && <p className="management-item-card__description">{record.description}</p>}
                  <div className="management-item-card__details">
                    {record.category && <p><strong>Category:</strong> {record.category}</p>}
                    {record.department && (
                      <p><strong>Department:</strong> {departments.find((item) => item.id === record.department)?.name || 'Unavailable'}</p>
                    )}
                    {record.price != null && <p><strong>Price:</strong> {record.currency || 'INR'} {record.price}</p>}
                    {record.charges != null && <p><strong>Charges:</strong> {record.charges}</p>}
                    {record.availability && <p><strong>Availability:</strong> {record.availability}</p>}
                    {record.is_available !== undefined && <p><strong>Patient availability:</strong> {record.is_available ? 'Available' : 'Unavailable'}</p>}
                    {record.turnaround_time_minutes && <p><strong>Turnaround:</strong> {record.turnaround_time_minutes} minutes</p>}
                  </div>
                  <div className="management-actions">
                    <Button variant="ghost" size="sm" onClick={() => openEditor(record)} disabled={saving}>Edit</Button>
                    {resource !== 'departments' && record.is_active && (
                      <Button variant="ghost" size="sm" onClick={() => toggleAvailability(record)} disabled={saving}>
                        {resource === 'facilities'
                          ? (record.availability === 'available' ? 'Set unavailable' : 'Set available')
                          : (record.is_available ? 'Set unavailable' : 'Set available')}
                      </Button>
                    )}
                    {record.is_active && (
                      <Button variant="ghost" size="sm" className="management-actions__delete" onClick={() => deactivate(record)} disabled={saving}>
                        Deactivate
                      </Button>
                    )}
                    {!record.is_active && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={async () => {
                          setSaving(true);
                          try {
                            await updateHospitalResource(hospitalId, resource, record.id, { is_active: true });
                            setMessage(`${config.singular[0].toUpperCase()}${config.singular.slice(1)} reactivated.`);
                            await loadRecords();
                          } catch (requestError) {
                            setError(getApiErrorMessage(requestError, `${config.singular} could not be reactivated.`));
                          } finally {
                            setSaving(false);
                          }
                        }}
                        disabled={saving}
                      >
                        Reactivate
                      </Button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <EmptyState
              title={records.length ? 'No matching records' : `No ${config.title.toLowerCase()} yet`}
              description={records.length ? 'Try another search.' : `Add a ${config.singular} to manage it here.`}
              action={!records.length && <Button onClick={() => openEditor()}><Plus size={16} aria-hidden="true" /> Add {config.singular}</Button>}
            />
          )}
        </Card>
      )}
      {dialog && (
        <ManagementDialog
          title={dialog.mode === 'edit' ? `Edit ${config.singular}` : `Add ${config.singular}`}
          description="Changes are saved to the hospital record in HealthNav."
          onClose={closeEditor}
        >
          <ResourceForm
            config={config}
            draft={draft}
            onChange={updateField}
            onSubmit={submit}
            onCancel={closeEditor}
            errors={fieldErrors}
            saving={saving}
            departments={departments}
          />
        </ManagementDialog>
      )}
    </div>
  );
}
