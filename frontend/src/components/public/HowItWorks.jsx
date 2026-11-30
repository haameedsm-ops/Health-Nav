// How It Works component – three simple steps
import { Search, Layers, CheckCircle } from 'lucide-react';
import Card from '../../components/ui/Card';

const steps = [
  {
    number: '1',
    title: 'Search',
    description: 'Find hospitals by city, specialty or name.',
    icon: Search,
  },
  {
    number: '2',
    title: 'Compare',
    description: 'Explore doctors, facilities, services and transparent fees.',
    icon: Layers,
  },
  {
    number: '3',
    title: 'Choose',
    description: 'Select a hospital that best fits your healthcare needs.',
    icon: CheckCircle,
  },
];

export default function HowItWorks() {
  return (
    <section
      className="how-it-works"
      style={{ padding: 'var(--space-8)' }}
    >
      <h2
        style={{
          fontSize: 'var(--text-2xl)',
          marginBottom: 'var(--space-6)',
          textAlign: 'center',
        }}
      >
        How It Works
      </h2>

      <div className="how-it-works__grid">
        {steps.map((s) => {
          const Icon = s.icon;

          return (
            <Card
              key={s.number}
              className="how-it-works__card"
            >
              <span
                className="how-it-works__number"
              >
                {s.number}
              </span>

              <Icon
                size={48}
                color="var(--color-primary)"
                aria-hidden="true"
              />

              <h3>{s.title}</h3>

              <p>{s.description}</p>
            </Card>
          );
        })}
      </div>
    </section>
  );
}