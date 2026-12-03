import { Link } from 'react-router-dom';
import { Building2, Stethoscope, UserRound } from 'lucide-react';
import Card from '../../components/ui/Card';
import './auth-pages.css';

const registrationOptions = [
  {
    to: '/register/patient',
    title: 'Patient Registration',
    description: 'Create an account to find and compare hospitals, doctors, and services.',
    action: 'Register as a patient',
    icon: UserRound,
  },
  {
    to: '/register/doctor',
    title: 'Doctor Registration',
    description: 'Submit your professional details for credential review.',
    action: 'Register as a doctor',
    icon: Stethoscope,
  },
  {
    to: '/register/hospital',
    title: 'Hospital Registration',
    description: 'Apply to list and manage your hospital on HealthNav.',
    action: 'Register a hospital',
    icon: Building2,
  },
];

export default function RegistrationChoicePage() {
  return (
    <div className="auth-page auth-registration-page">
      <div className="auth-page__intro">
        <p className="auth-page__eyebrow">Get started with HealthNav</p>
        <h1>Choose your registration</h1>
        <p>Select the account type that best describes you.</p>
      </div>

      <div className="auth-registration-options">
        {registrationOptions.map(({ to, title, description, action, icon: Icon }) => (
          <Link className="auth-registration-option" key={to} to={to}>
            <Card className="auth-registration-option__card">
              <span className="auth-page__icon">
                <Icon size={22} aria-hidden="true" />
              </span>
              <h2>{title}</h2>
              <p>{description}</p>
              <span className="auth-registration-option__action">{action}</span>
            </Card>
          </Link>
        ))}
      </div>

      <div className="auth-page__links">
        <p>Already have an account? <Link to="/login">Sign in</Link></p>
      </div>
    </div>
  );
}
