// Why HealthNav component – highlights platform benefits
import Card from '../../components/ui/Card';
import { MapPin, Search, Stethoscope, HeartPulse } from 'lucide-react';

const features = [
  {
    title: 'Locate Hospitals Easily',
    description: 'Search by city, specialty, or name to find verified hospitals close to you.',
    icon: MapPin,
  },
  {
    title: 'Transparent Fees',
    description: 'Compare consultation fees across hospitals and doctors in one view.',
    icon: Search,
  },
  {
    title: 'Explore Doctors & Departments',
    description: 'Browse specialist doctors, their departments and qualifications.',
    icon: Stethoscope,
  },
  {
    title: 'Facilities & Services',
    description: 'Discover available facilities, diagnostics and services at each hospital.',
    icon: HeartPulse,
  },
];

export default function WhyHealthNav() {
  return (
    <section className="why-healthnav homepage-section">
      <div className="homepage-section__heading">
        <p className="homepage-section__eyebrow">Better informed care decisions</p>
        <h2>Why Choose HealthNav?</h2>
        <p>Useful information, brought together to help you explore with confidence.</p>
      </div>
      <div className="why-healthnav__grid">
        {features.map((f) => {
          const Icon = f.icon;
          return (
            <Card key={f.title} className="why-healthnav__card">
              <Icon size={40} color="var(--color-primary)" aria-hidden="true" />
              <h3>{f.title}</h3>
              <p>{f.description}</p>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
